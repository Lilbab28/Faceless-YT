--[[
	Conveyor spawning and buying.

	Each base runs its own conveyor. Buying is safe (it happens inside your
	walls); stealing is dangerous (it happens inside someone else's). Keeping
	those two on opposite sides of the risk line is what makes leaving home a
	decision instead of a chore.

	The rarity roll is server-side and never told to the client in advance --
	a client that knows the next roll is a client that can decide whether to be
	standing there for it.
]]

local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local TweenService = game:GetService("TweenService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local GooberModel = require(Shared.GooberModel)
local Remotes = require(Shared.Remotes)

local DataService = require(script.Parent.DataService)
local BaseService = require(script.Parent.BaseService)
local WorldBuilder = require(script.Parent.WorldBuilder)

local GooberService = {}

local notify = Remotes.Get("Notify")

-- baseIndex -> { Model = Model, GooberId = string, ExpiresAt = number }
local active = {}

--[[ Rolling ]]

-- Luck raises the weight of every tier above common, more sharply the higher
-- the tier. The exponent divisor (3) is the knob: lower makes max-luck players
-- drown in Divines, higher makes the upgrade feel worthless.
local function rollGoober(luck: number)
	local weights = {}
	local total = 0
	for index, rarity in ipairs(Config.Rarities) do
		local weight = rarity.Weight * luck ^ ((index - 1) / 3)
		weights[index] = weight
		total += weight
	end

	local roll = math.random() * total
	local chosenRarity = Config.Rarities[1]
	for index, rarity in ipairs(Config.Rarities) do
		roll -= weights[index]
		if roll <= 0 then
			chosenRarity = rarity
			break
		end
	end

	local pool = Config.GetGoobersOfRarity(chosenRarity.Id)
	if #pool == 0 then
		pool = Config.GetGoobersOfRarity("common")
	end
	return pool[math.random(1, #pool)]
end

--[[ Spawning ]]

local function clearConveyor(baseIndex: number)
	local entry = active[baseIndex]
	if entry then
		if entry.Model.Parent then
			entry.Model:Destroy()
		end
		active[baseIndex] = nil
	end
end

local function spawnOnConveyor(baseIndex: number, player: Player)
	local model = WorldBuilder.GetBaseModel(baseIndex)
	local spawnPoint = model and model:FindFirstChild("ConveyorSpawn") :: BasePart?
	if not spawnPoint then
		return
	end

	local data = DataService.Get(player)
	if not data then
		return
	end

	local luck = Config.GetUpgradeValue(Config.GetUpgrade("luck"), data.Upgrades.luck)
	local goober = rollGoober(luck)

	local gooberModel = GooberModel.Build(goober.Id)
	if not gooberModel then
		return
	end
	GooberModel.AddLabel(gooberModel, true)

	gooberModel:PivotTo(CFrame.new(spawnPoint.Position + Vector3.new(0, 2, 0)))
	gooberModel:SetAttribute("BaseIndex", baseIndex)

	local body = gooberModel.PrimaryPart :: BasePart
	body.Anchored = true

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "BuyPrompt"
	prompt.ActionText = "Buy"
	prompt.ObjectText = goober.Name
	prompt.HoldDuration = 0.25
	prompt.MaxActivationDistance = 12
	prompt.RequiresLineOfSight = false
	prompt.Parent = body

	gooberModel.Parent = model

	-- A gentle bob so the conveyor never looks frozen.
	TweenService:Create(
		body,
		TweenInfo.new(1.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true),
		{ CFrame = body.CFrame * CFrame.new(0, 0.8, 0) }
	):Play()

	active[baseIndex] = {
		Model = gooberModel,
		GooberId = goober.Id,
		ExpiresAt = os.clock() + Config.Spawner.DespawnSeconds,
	}

	-- A high roll is worth announcing: it tells everyone there is something
	-- worth stealing at that base, which is free drama.
	if Config.GetRarityIndex(goober.Rarity) >= 6 then
		notify:FireAllClients({
			Kind = "rareSpawn",
			PlayerName = player.DisplayName,
			GooberName = goober.Name,
			RarityName = Config.GetRarity(goober.Rarity).Name,
			RarityColor = Config.GetRarity(goober.Rarity).Color,
		})
	end
end

--[[ Buying ]]

local function tryBuy(player: Player, gooberModel: Model)
	local baseIndex = gooberModel:GetAttribute("BaseIndex")
	if BaseService.GetBaseIndex(player) ~= baseIndex then
		-- Someone else's conveyor. Their goober, their purchase.
		notify:FireClient(player, { Kind = "notYourConveyor" })
		return
	end

	local entry = active[baseIndex]
	if not entry or entry.Model ~= gooberModel then
		return
	end

	local data = DataService.Get(player)
	if not data then
		return
	end

	local goober = Config.GetGoober(entry.GooberId)
	local price = Config.GetGooberPrice(goober)

	if data.Cash < price then
		notify:FireClient(player, { Kind = "poor", Needed = price - data.Cash })
		return
	end
	if not BaseService.CanAccept(player, entry.GooberId) then
		notify:FireClient(player, { Kind = "noSlots" })
		return
	end

	data.Cash -= price
	DataService.MarkDirty(player)

	if not BaseService.Place(player, goober.Id) then
		-- Placement failed after taking payment: refund rather than eat it.
		data.Cash += price
		DataService.MarkDirty(player)
		return
	end

	clearConveyor(baseIndex)

	notify:FireClient(player, {
		Kind = "bought",
		Name = goober.Name,
		Income = goober.Income,
		RarityColor = Config.GetRarity(goober.Rarity).Color,
	})

	-- Restock quickly so the conveyor is never empty right after a purchase.
	task.delay(1.5, function()
		if player.Parent and BaseService.GetBaseIndex(player) == baseIndex and not active[baseIndex] then
			spawnOnConveyor(baseIndex, player)
		end
	end)
end

function GooberService.Start()
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name ~= "BuyPrompt" then
			return
		end
		local model = prompt.Parent and prompt.Parent.Parent
		if model and model:IsA("Model") and model:GetAttribute("GooberId") then
			tryBuy(player, model)
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		local baseIndex = BaseService.GetBaseIndex(player)
		if baseIndex then
			clearConveyor(baseIndex)
		end
	end)

	-- Conveyor tick: restock empty belts, expire stale goobers.
	task.spawn(function()
		while true do
			task.wait(1)
			local now = os.clock()

			for baseIndex, entry in pairs(active) do
				if now >= entry.ExpiresAt then
					clearConveyor(baseIndex)
				end
			end

			for _, player in ipairs(Players:GetPlayers()) do
				local baseIndex = BaseService.GetBaseIndex(player)
				if baseIndex and not active[baseIndex] and DataService.IsLoaded(player) then
					spawnOnConveyor(baseIndex, player)
				end
			end
		end
	end)
end

return GooberService
