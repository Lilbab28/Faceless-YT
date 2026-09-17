--[[
	Upgrades, slot purchases and rebirth.

	Every handler treats its argument as hostile. A RemoteEvent is a public API:
	anyone can call it with anything, at any rate, in any order. So each one
	re-derives cost from Config instead of trusting a number sent up, checks
	affordability server-side, and is rate limited so a spammed remote cannot
	race the balance check.
]]

local Players = game:GetService("Players")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Remotes = require(Shared.Remotes)

local DataService = require(script.Parent.DataService)
local BaseService = require(script.Parent.BaseService)

local ProgressionService = {}

local requestUpgrade = Remotes.Get("RequestUpgrade")
local requestRebirth = Remotes.Get("RequestRebirth")
local requestBuySlot = Remotes.Get("RequestBuySlot")
local notify = Remotes.Get("Notify")

local RATE_LIMIT = 0.15
local lastRequest = {}

local function throttled(player: Player, action: string): boolean
	local bucket = lastRequest[player]
	if not bucket then
		bucket = {}
		lastRequest[player] = bucket
	end
	local now = os.clock()
	if bucket[action] and now - bucket[action] < RATE_LIMIT then
		return true
	end
	bucket[action] = now
	return false
end

local function onRequestUpgrade(player: Player, upgradeId: unknown)
	if throttled(player, "upgrade") or type(upgradeId) ~= "string" then
		return
	end

	local upgrade = Config.GetUpgrade(upgradeId)
	local data = DataService.Get(player)
	if not upgrade or not data then
		return
	end

	local level = data.Upgrades[upgradeId]
	local cost = Config.GetUpgradeCost(upgrade, level)
	if not cost then
		notify:FireClient(player, { Kind = "maxed", Name = upgrade.Name })
		return
	end
	if data.Cash < cost then
		notify:FireClient(player, { Kind = "poor", Needed = cost - data.Cash })
		return
	end

	data.Cash -= cost
	data.Upgrades[upgradeId] = level + 1
	DataService.MarkDirty(player)
	BaseService.RefreshBase(player)

	if upgradeId == "speed" then
		-- Required here: StealService owns walkspeed because carrying modifies it.
		local StealService = require(script.Parent.StealService)
		StealService.ApplyWalkSpeed(player)
	end

	notify:FireClient(player, { Kind = "upgraded", Name = upgrade.Name, Level = level + 1 })
end

local function onRequestBuySlot(player: Player)
	if throttled(player, "slot") then
		return
	end

	local data = DataService.Get(player)
	if not data then
		return
	end

	local cost = Config.GetSlotCost(data.Slots)
	if not cost then
		notify:FireClient(player, { Kind = "maxed", Name = "Slots" })
		return
	end
	if data.Cash < cost then
		notify:FireClient(player, { Kind = "poor", Needed = cost - data.Cash })
		return
	end

	data.Cash -= cost
	data.Slots += 1
	DataService.MarkDirty(player)
	BaseService.RefreshBase(player)

	notify:FireClient(player, { Kind = "slotBought", Slots = data.Slots })
end

local function onRequestRebirth(player: Player)
	if throttled(player, "rebirth") then
		return
	end

	local data = DataService.Get(player)
	if not data then
		return
	end

	local cost = Config.GetRebirthCost(data.Rebirths)
	if data.Cash < cost then
		notify:FireClient(player, { Kind = "poor", Needed = cost - data.Cash })
		return
	end

	data.Rebirths += 1
	-- Reseed rather than zeroing: a rebirthed player with no income and no
	-- cash is in the same cold-start deadlock as a brand new one.
	data.Cash = Config.Economy.StartingCash
	data.Slots = Config.Base.StartingSlots
	for _, upgrade in ipairs(Config.Upgrades) do
		data.Upgrades[upgrade.Id] = 1
	end

	-- Vaulted goobers survive rebirth. Without this, rebirth is a wipe that
	-- players refuse to press, and the whole prestige loop stalls.
	local kept = {}
	for _, entry in ipairs(data.Goobers) do
		if entry.Vault then
			table.insert(kept, entry)
		end
	end
	if #kept == 0 then
		table.insert(kept, { Id = Config.Economy.StarterGooberId, Vault = false })
	end
	data.Goobers = kept

	DataService.MarkDirty(player)
	BaseService.RefreshBase(player)

	notify:FireAllClients({
		Kind = "rebirth",
		PlayerName = player.DisplayName,
		Rebirths = data.Rebirths,
		Multiplier = Config.GetRebirthMultiplier(data.Rebirths),
	})
end

function ProgressionService.Start()
	requestUpgrade.OnServerEvent:Connect(onRequestUpgrade)
	requestBuySlot.OnServerEvent:Connect(onRequestBuySlot)
	requestRebirth.OnServerEvent:Connect(onRequestRebirth)

	Players.PlayerRemoving:Connect(function(player)
		lastRequest[player] = nil
	end)
end

return ProgressionService
