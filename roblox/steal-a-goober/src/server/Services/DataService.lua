--[[
	Player data with session locking.

	Session locking is the part people skip, and it is what causes the classic
	"I lost all my progress" report: a player teleports or rejoins while an old
	server is still holding their data, and the older server's save overwrites
	the newer one. We take a lock keyed on JobId before reading, and only a lock
	older than Config.Data.LockTimeoutSeconds (a crashed server) can be stolen.
]]

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Remotes = require(Shared.Remotes)

local DataService = {}

local store = DataStoreService:GetDataStore(Config.Data.StoreName)
local stateChanged = Remotes.Get("StateChanged")

-- userId -> { Data = table, Loaded = boolean, Dirty = boolean, Releasing = boolean }
local profiles = {}

local function defaultData()
	local upgrades = {}
	for _, upgrade in ipairs(Config.Upgrades) do
		upgrades[upgrade.Id] = 1
	end

	return {
		Cash = Config.Economy.StartingCash,
		Rebirths = 0,
		Upgrades = upgrades,
		Slots = Config.Base.StartingSlots,
		-- Placed goobers: { { Id = gooberId, Vault = boolean } }
		-- Seeded with a free starter; see Config.Economy for why.
		Goobers = { { Id = Config.Economy.StarterGooberId, Vault = false } },
		TotalEarned = 0,
		TotalStolen = 0,
		TimesRobbed = 0,
		PlayTime = 0,
		FirstJoin = os.time(),
		LastSeen = os.time(),
	}
end

-- Adds any keys introduced after a player last saved, so schema changes never
-- require a wipe.
local function reconcile(data)
	local template = defaultData()
	for key, value in pairs(template) do
		if data[key] == nil then
			data[key] = value
		end
	end
	for _, upgrade in ipairs(Config.Upgrades) do
		if type(data.Upgrades[upgrade.Id]) ~= "number" then
			data.Upgrades[upgrade.Id] = 1
		end
	end

	-- Drop goobers whose id no longer exists (roster changes between updates)
	-- rather than letting a nil lookup break income for the whole save.
	if type(data.Goobers) ~= "table" then
		data.Goobers = {}
	end
	local kept = {}
	for _, entry in ipairs(data.Goobers) do
		if type(entry) == "table" and Config.GetGoober(entry.Id) then
			table.insert(kept, { Id = entry.Id, Vault = entry.Vault == true })
		end
	end
	data.Goobers = kept

	data.Slots = math.clamp(tonumber(data.Slots) or Config.Base.StartingSlots, Config.Base.StartingSlots, Config.Base.MaxSlots)

	return data
end

local function retry(label, fn)
	local attempt = 0
	while attempt < Config.Data.MaxRetries do
		attempt += 1
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		warn(string.format("[DataService] %s attempt %d failed: %s", label, attempt, tostring(result)))
		task.wait(2 ^ attempt)
	end
	return false, nil
end

local function key(userId: number): string
	return "player_" .. userId
end

--[[ Public ]]

function DataService.Get(player: Player)
	local profile = profiles[player.UserId]
	return profile and profile.Loaded and profile.Data or nil
end

function DataService.IsLoaded(player: Player): boolean
	local profile = profiles[player.UserId]
	return profile ~= nil and profile.Loaded
end

-- Marks the profile for the next replication tick. Batching means a burst of
-- 30 orb pickups sends one update, not thirty.
function DataService.MarkDirty(player: Player)
	local profile = profiles[player.UserId]
	if profile then
		profile.Dirty = true
	end
end

function DataService.PushState(player: Player)
	local data = DataService.Get(player)
	if not data then
		return
	end

	stateChanged:FireClient(player, {
		Cash = data.Cash,
		Rebirths = data.Rebirths,
		Upgrades = data.Upgrades,
		Slots = data.Slots,
		Goobers = data.Goobers,
		VaultSlots = Config.GetVaultSlots(data.Rebirths),
		TotalEarned = data.TotalEarned,
		TotalStolen = data.TotalStolen,
		TimesRobbed = data.TimesRobbed,
		Multiplier = Config.GetRebirthMultiplier(data.Rebirths),
	})
end

function DataService.GetUpgradeLevel(player: Player, upgradeId: string): number
	local data = DataService.Get(player)
	return data and data.Upgrades[upgradeId] or 1
end

function DataService.GetUpgradeValue(player: Player, upgradeId: string): number
	local upgrade = Config.GetUpgrade(upgradeId)
	if not upgrade then
		return 0
	end
	return Config.GetUpgradeValue(upgrade, DataService.GetUpgradeLevel(player, upgradeId))
end

function DataService.AddCash(player: Player, amount: number)
	local data = DataService.Get(player)
	if not data then
		return
	end
	data.Cash = math.max(0, data.Cash + amount)
	if amount > 0 then
		data.TotalEarned += amount
	end
	DataService.MarkDirty(player)
end

--[[ Lifecycle ]]

local function acquire(userId: number)
	local jobId = game.JobId ~= "" and game.JobId or "studio"

	local ok, result = retry("load " .. userId, function()
		return store:UpdateAsync(key(userId), function(stored)
			stored = stored or { data = defaultData(), lock = nil }

			local lock = stored.lock
			if lock and lock.jobId ~= jobId then
				local age = os.time() - (lock.timestamp or 0)
				if age < Config.Data.LockTimeoutSeconds then
					-- Live lock on another server. Abort the write and retry.
					return nil
				end
			end

			stored.lock = { jobId = jobId, timestamp = os.time() }
			return stored
		end)
	end)

	if not ok or not result then
		return nil
	end
	return reconcile(result.data)
end

-- `keepLock` saves without giving up the session: used by autosave, so there is
-- never a window where another server can claim a still-playing player.
local function save(userId: number, data, keepLock: boolean)
	local jobId = game.JobId ~= "" and game.JobId or "studio"
	data.LastSeen = os.time()

	retry("save " .. userId, function()
		return store:UpdateAsync(key(userId), function(stored)
			-- Do not clobber a server that legitimately stole our lock.
			if stored and stored.lock and stored.lock.jobId ~= jobId then
				return nil
			end
			return {
				data = data,
				lock = keepLock and { jobId = jobId, timestamp = os.time() } or nil,
			}
		end)
	end)
end

local function release(userId: number, data)
	save(userId, data, false)
end

local function onPlayerAdded(player: Player)
	profiles[player.UserId] = { Data = nil, Loaded = false, Dirty = false, Releasing = false }

	local data = acquire(player.UserId)

	if not data then
		player:Kick("Could not load your save. Please rejoin in a moment — your progress is safe.")
		profiles[player.UserId] = nil
		return
	end

	-- Player left during the yield.
	if not player.Parent then
		release(player.UserId, data)
		profiles[player.UserId] = nil
		return
	end

	-- A goober being carried at disconnect is deliberately not persisted.
	-- Persisting in-transit items is the single easiest duplication exploit in
	-- this genre: carry, alt-F4, rejoin, and the item exists twice.

	local profile = profiles[player.UserId]
	profile.Data = data
	profile.Loaded = true

	DataService.PushState(player)
end

local function onPlayerRemoving(player: Player)
	local profile = profiles[player.UserId]
	if not profile or profile.Releasing then
		return
	end
	profile.Releasing = true

	if profile.Loaded then
		release(player.UserId, profile.Data)
	end
	profiles[player.UserId] = nil
end

function DataService.Start()
	Players.PlayerAdded:Connect(function(player)
		task.spawn(onPlayerAdded, player)
	end)
	Players.PlayerRemoving:Connect(onPlayerRemoving)

	-- Players who joined before this ran (Studio play-solo timing).
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(onPlayerAdded, player)
	end

	-- Replication tick: push batched changes to their owner.
	RunService.Heartbeat:Connect(function()
		for userId, profile in pairs(profiles) do
			if profile.Dirty and profile.Loaded then
				profile.Dirty = false
				local player = Players:GetPlayerByUserId(userId)
				if player then
					DataService.PushState(player)
				end
			end
		end
	end)

	-- Autosave.
	task.spawn(function()
		while true do
			task.wait(Config.Data.AutosaveSeconds)
			for userId, profile in pairs(profiles) do
				if profile.Loaded and not profile.Releasing then
					profile.Data.PlayTime += Config.Data.AutosaveSeconds
					task.spawn(save, userId, profile.Data, true)
				end
			end
		end
	end)

	game:BindToClose(function()
		for _, player in ipairs(Players:GetPlayers()) do
			task.spawn(onPlayerRemoving, player)
		end
		-- Give the saves time to land before the server dies.
		local deadline = os.clock() + 20
		while next(profiles) and os.clock() < deadline do
			task.wait(0.2)
		end
	end)
end

return DataService
