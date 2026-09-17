--[[
	Base ownership, passive income, heat and locking.

	Income is paid on a one-second tick rather than per frame. Paying per frame
	makes the number jitter, costs replication bandwidth for no gain, and makes
	every balance calculation depend on framerate -- which means a player on a
	bad phone earns less than a player on a PC for no reason.
]]

local Players = game:GetService("Players")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Format = require(Shared.Format)
local Remotes = require(Shared.Remotes)

local DataService = require(script.Parent.DataService)
local WorldBuilder = require(script.Parent.WorldBuilder)

local BaseService = {}

local notify = Remotes.Get("Notify")

-- baseIndex -> userId (0 when free)
local owners = {}
-- userId -> baseIndex
local basesByUser = {}
-- userId -> os.clock() when their lock expires / when they may lock again
local lockUntil = {}
local lockReadyAt = {}

for index = 1, Config.Base.Count do
	owners[index] = 0
end

--[[ Ownership ]]

function BaseService.GetBaseIndex(player: Player): number?
	return basesByUser[player.UserId]
end

function BaseService.GetOwner(baseIndex: number): Player?
	local userId = owners[baseIndex]
	return userId ~= 0 and Players:GetPlayerByUserId(userId) or nil
end

-- Which base is this position inside? Used for drop-off and for deciding
-- whether a thief is standing somewhere they should not be.
function BaseService.GetBaseIndexAtPosition(position: Vector3): number?
	for index = 1, Config.Base.Count do
		local origin = Config.GetBaseOrigin(index)
		if
			math.abs(position.X - origin.X) <= Config.Base.Size.X / 2
			and math.abs(position.Z - origin.Z) <= Config.Base.Size.Z / 2
		then
			return index
		end
	end
	return nil
end

function BaseService.IsLocked(baseIndex: number): boolean
	local userId = owners[baseIndex]
	if userId == 0 then
		return false
	end
	return (lockUntil[userId] or 0) > os.clock()
end

local function assignBase(player: Player): number?
	for index = 1, Config.Base.Count do
		if owners[index] == 0 then
			owners[index] = player.UserId
			basesByUser[player.UserId] = index
			return index
		end
	end
	return nil
end

local function releaseBase(player: Player)
	local index = basesByUser[player.UserId]
	if not index then
		return
	end
	owners[index] = 0
	basesByUser[player.UserId] = nil
	lockUntil[player.UserId] = nil
	lockReadyAt[player.UserId] = nil

	local model = WorldBuilder.GetBaseModel(index)
	if model then
		model:SetAttribute("OwnerUserId", 0)
		model:SetAttribute("Locked", false)
		model:SetAttribute("Heat", 0)
	end
end

--[[ Income ]]

function BaseService.GetIncomePerSecond(player: Player): number
	local data = DataService.Get(player)
	if not data then
		return 0
	end

	local raw = 0
	for _, entry in ipairs(data.Goobers) do
		local goober = Config.GetGoober(entry.Id)
		if goober then
			raw += goober.Income
		end
	end

	local payout = Config.GetUpgradeValue(Config.GetUpgrade("income"), data.Upgrades.income)
	local total = raw * payout * Config.GetRebirthMultiplier(data.Rebirths)

	local baseIndex = basesByUser[player.UserId]
	if baseIndex and BaseService.IsLocked(baseIndex) then
		total *= Config.Base.LockedIncomeMultiplier
	end

	return total
end

--[[ Placement ]]

function BaseService.GetUsedSlots(data): (number, number)
	local normal, vault = 0, 0
	for _, entry in ipairs(data.Goobers) do
		if entry.Vault then
			vault += 1
		else
			normal += 1
		end
	end
	return normal, vault
end

function BaseService.CanPlace(player: Player): boolean
	local data = DataService.Get(player)
	if not data then
		return false
	end
	local normal = BaseService.GetUsedSlots(data)
	return normal < data.Slots
end

-- Finds the weakest non-vaulted goober, which is what a better one displaces.
-- Returns its position in data.Goobers, its id and its income.
local function findWeakest(data): (number?, string?, number)
	local position, id, income = nil, nil, math.huge
	for index, entry in ipairs(data.Goobers) do
		if not entry.Vault then
			local goober = Config.GetGoober(entry.Id)
			if goober and goober.Income < income then
				position, id, income = index, entry.Id, goober.Income
			end
		end
	end
	return position, id, income
end

--[[
	Can this player take this goober at all?

	A full base does not mean "no": if the incoming goober beats the weakest one
	already placed, it displaces it. Without this the game dead-ends -- a player
	whose four starting slots are full of Commons could never accept a Divine,
	so their income would be capped by whatever they happened to pull first.
	That is the difference between an economy that grows and one that stalls.
]]
function BaseService.CanAccept(player: Player, gooberId: string): boolean
	local data = DataService.Get(player)
	local incoming = Config.GetGoober(gooberId)
	if not data or not incoming then
		return false
	end
	if BaseService.CanPlace(player) then
		return true
	end
	local _, _, weakestIncome = findWeakest(data)
	return incoming.Income > weakestIncome
end

-- Returns success, plus the id of anything it displaced.
function BaseService.Place(player: Player, gooberId: string): (boolean, string?)
	local data = DataService.Get(player)
	local incoming = Config.GetGoober(gooberId)
	if not data or not incoming then
		return false, nil
	end

	if BaseService.CanPlace(player) then
		table.insert(data.Goobers, { Id = gooberId, Vault = false })
		DataService.MarkDirty(player)
		BaseService.RefreshBase(player)
		return true, nil
	end

	local position, weakestId, weakestIncome = findWeakest(data)
	if not position or incoming.Income <= weakestIncome then
		return false, nil
	end

	data.Goobers[position] = { Id = gooberId, Vault = false }
	DataService.MarkDirty(player)
	BaseService.RefreshBase(player)

	notify:FireClient(player, {
		Kind = "replaced",
		Name = incoming.Name,
		ReplacedName = Config.GetGoober(weakestId).Name,
	})

	return true, weakestId
end

-- Removes one goober by id. Vault entries are never removable by a thief;
-- `allowVault` is only true for the owner moving things around.
function BaseService.Remove(player: Player, slotIndex: number, isVault: boolean): string?
	local data = DataService.Get(player)
	if not data then
		return nil
	end

	local seen = 0
	for position, entry in ipairs(data.Goobers) do
		if entry.Vault == isVault then
			seen += 1
			if seen == slotIndex then
				table.remove(data.Goobers, position)
				DataService.MarkDirty(player)
				BaseService.RefreshBase(player)
				return entry.Id
			end
		end
	end
	return nil
end

function BaseService.MoveToVault(player: Player, slotIndex: number): boolean
	local data = DataService.Get(player)
	if not data then
		return false
	end

	local _, vaultUsed = BaseService.GetUsedSlots(data)
	if vaultUsed >= Config.GetVaultSlots(data.Rebirths) then
		notify:FireClient(player, { Kind = "vaultFull" })
		return false
	end

	local seen = 0
	for _, entry in ipairs(data.Goobers) do
		if not entry.Vault then
			seen += 1
			if seen == slotIndex then
				entry.Vault = true
				DataService.MarkDirty(player)
				BaseService.RefreshBase(player)
				notify:FireClient(player, { Kind = "vaulted", Name = Config.GetGoober(entry.Id).Name })
				return true
			end
		end
	end
	return false
end

--[[ Locking ]]

function BaseService.TryLock(player: Player): boolean
	local baseIndex = basesByUser[player.UserId]
	if not baseIndex then
		return false
	end

	local now = os.clock()
	if (lockReadyAt[player.UserId] or 0) > now then
		notify:FireClient(player, {
			Kind = "lockCooldown",
			Seconds = math.ceil(lockReadyAt[player.UserId] - now),
		})
		return false
	end

	lockUntil[player.UserId] = now + Config.Base.LockDurationSeconds
	lockReadyAt[player.UserId] = now + Config.Base.LockCooldownSeconds
	BaseService.RefreshBase(player)
	notify:FireClient(player, { Kind = "locked", Seconds = Config.Base.LockDurationSeconds })
	return true
end

--[[ Visuals ]]

local function setSlotVisual(pad: BasePart, gooberId: string?, unlocked: boolean, cost: number?)
	local gui = pad:FindFirstChildOfClass("BillboardGui")
	local label = gui and gui:FindFirstChild("Label") :: TextLabel?
	local prompt = pad:FindFirstChild("SlotPrompt") :: ProximityPrompt?

	if not unlocked then
		pad.Transparency = 0.7
		pad.Color = Color3.fromRGB(40, 42, 52)
		if label then
			label.Text = cost and string.format("Unlock  %s%s", Config.Currency.Symbol, Format.Short(cost)) or "Locked"
			label.TextColor3 = Color3.fromRGB(160, 160, 170)
		end
		if prompt then
			prompt.Enabled = false
		end
		return
	end

	pad.Transparency = 0

	if not gooberId then
		pad.Color = pad:GetAttribute("IsVault") and Color3.fromRGB(150, 120, 50) or Color3.fromRGB(70, 74, 92)
		if label then
			label.Text = ""
		end
		if prompt then
			prompt.Enabled = false
		end
		return
	end

	local goober = Config.GetGoober(gooberId)
	local rarity = Config.GetRarity(goober.Rarity)

	pad.Color = goober.Color
	if label then
		label.Text = string.format(
			"%s\n%s%s/s",
			goober.Name,
			Config.Currency.Symbol,
			Format.Short(goober.Income)
		)
		label.TextColor3 = rarity.Color
	end
	if prompt then
		prompt.Enabled = true
		prompt.ObjectText = goober.Name
		prompt.ActionText = pad:GetAttribute("IsVault") and "Vaulted" or "Steal"
	end
end

function BaseService.RefreshBase(player: Player)
	local baseIndex = basesByUser[player.UserId]
	local data = DataService.Get(player)
	if not baseIndex or not data then
		return
	end

	local model = WorldBuilder.GetBaseModel(baseIndex)
	if not model then
		return
	end

	local income = BaseService.GetIncomePerSecond(player)
	model:SetAttribute("OwnerUserId", player.UserId)

	-- Owner nameplate.
	local sign = model:FindFirstChild("Sign")
	local gui = sign and sign:FindFirstChildOfClass("BillboardGui")
	local ownerLabel = gui and gui:FindFirstChild("Label") :: TextLabel?
	if ownerLabel then
		ownerLabel.Text = string.format(
			"%s\n%s%s/s",
			player.DisplayName,
			Config.Currency.Symbol,
			Format.Short(income)
		)
	end

	-- Heat: normalised 0-1 from income, drives glow and client-side markers.
	local heat = math.clamp(
		(income - Config.Heat.MinHeatIncome) / (Config.Heat.FullHeatIncome - Config.Heat.MinHeatIncome),
		0,
		1
	)
	model:SetAttribute("Heat", heat)
	local glow = model:FindFirstChild("HeatGlow") :: BasePart?
	if glow then
		glow.Transparency = heat > 0 and (1 - heat * 0.65) or 1
	end

	-- Lock barrier.
	local locked = BaseService.IsLocked(baseIndex)
	model:SetAttribute("Locked", locked)
	local barrier = model:FindFirstChild("LockBarrier") :: BasePart?
	if barrier then
		barrier.CanCollide = locked
		barrier.Transparency = locked and 0.4 or 1
	end

	-- Pedestals. Placed goobers fill slots in order.
	local placed, vaulted = {}, {}
	for _, entry in ipairs(data.Goobers) do
		table.insert(entry.Vault and vaulted or placed, entry.Id)
	end

	local pedestals = model:FindFirstChild("Pedestals")
	if pedestals then
		for _, pad in ipairs(pedestals:GetChildren()) do
			local slot = pad:GetAttribute("SlotIndex")
			local unlocked = slot <= data.Slots
			setSlotVisual(
				pad :: BasePart,
				placed[slot],
				unlocked,
				not unlocked and slot == data.Slots + 1 and Config.GetSlotCost(data.Slots) or nil
			)
		end
	end

	local vaultFolder = model:FindFirstChild("Vault")
	if vaultFolder then
		local vaultSlots = Config.GetVaultSlots(data.Rebirths)
		for _, pad in ipairs(vaultFolder:GetChildren()) do
			local slot = pad:GetAttribute("SlotIndex")
			setSlotVisual(pad :: BasePart, vaulted[slot], slot <= vaultSlots, nil)
		end
	end
end

--[[ Lifecycle ]]

local function onPlayerAdded(player: Player)
	local deadline = os.clock() + 25
	while not DataService.IsLoaded(player) and os.clock() < deadline do
		task.wait(0.1)
	end
	if not player.Parent or not DataService.IsLoaded(player) then
		return
	end

	local index = assignBase(player)
	if not index then
		player:Kick("This server is full. Please try another.")
		return
	end

	BaseService.RefreshBase(player)
end

function BaseService.Start()
	Players.PlayerAdded:Connect(function(player)
		task.spawn(onPlayerAdded, player)
	end)
	Players.PlayerRemoving:Connect(releaseBase)
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(onPlayerAdded, player)
	end

	-- Income tick.
	task.spawn(function()
		while true do
			task.wait(Config.Tick.IncomeSeconds)
			for _, player in ipairs(Players:GetPlayers()) do
				if DataService.IsLoaded(player) then
					local income = BaseService.GetIncomePerSecond(player) * Config.Tick.IncomeSeconds
					if income > 0 then
						DataService.AddCash(player, income)
					end
				end
			end
		end
	end)

	-- Heat, lock expiry and nameplate refresh. Cheap enough to just re-run.
	task.spawn(function()
		while true do
			task.wait(1)
			for _, player in ipairs(Players:GetPlayers()) do
				if DataService.IsLoaded(player) then
					BaseService.RefreshBase(player)
				end
			end
		end
	end)
end

return BaseService
