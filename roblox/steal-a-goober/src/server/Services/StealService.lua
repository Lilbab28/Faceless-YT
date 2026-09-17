--[[
	Carrying, stealing, mugging and dropped goobers.

	This is the whole game. Everything here is tuned around one idea: a goober
	in transit must be tense to move and worth intercepting. A thief is slow,
	visible and announced; anyone can hit them; and the owner is told
	immediately and given a real chance to catch up.

	Authority notes:
	* Stealing runs off ProximityPrompts handled server-side, so the target is
	  read off the pedestal itself. A client cannot name the goober it wants.
	* RequestHit carries no target. The server finds who is in range from the
	  positions it already replicates, so the remote cannot be aimed at someone
	  across the map.
	* A goober being carried is not in anyone's save. It exists in exactly one
	  place at a time, which is what stops carry-and-disconnect duplication.
]]

local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local RunService = game:GetService("RunService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local GooberModel = require(Shared.GooberModel)
local Remotes = require(Shared.Remotes)

local DataService = require(script.Parent.DataService)
local BaseService = require(script.Parent.BaseService)

local StealService = {}

local notify = Remotes.Get("Notify")
local alert = Remotes.Get("Alert")
local requestHit = Remotes.Get("RequestHit")
local requestVault = Remotes.Get("RequestVault")
local requestLock = Remotes.Get("RequestLock")

-- userId -> { GooberId, Model, StolenFrom (userId or 0), Hits }
local carrying = {}
-- userId -> os.clock() deadlines
local stunnedUntil = {}
local robbedUntil = {}
local lastHitAt = {}
-- userId -> os.clock() at join, for the new-player grace window
local sessionStart = {}

-- Dropped goobers awaiting pickup or auto-return.
-- model -> { GooberId, OwnerUserId, ReturnAt }
local dropped = {}

--[[ Helpers ]]

local function getRoot(player: Player): BasePart?
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function getHumanoid(player: Player): Humanoid?
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid")
end

function StealService.IsCarrying(player: Player): boolean
	return carrying[player.UserId] ~= nil
end

-- A player is protected while they are genuinely new, or briefly after being
-- robbed. Both exist to stop the same thing: a player being farmed until they
-- quit, which is this genre's main churn source.
function StealService.IsProtected(player: Player): (boolean, string?)
	local data = DataService.Get(player)
	if not data then
		return true, "loading"
	end

	local sessionSeconds = os.clock() - (sessionStart[player.UserId] or os.clock())
	if data.PlayTime + sessionSeconds < Config.Carry.NewPlayerGraceSeconds then
		return true, "new"
	end
	if (robbedUntil[player.UserId] or 0) > os.clock() then
		return true, "recentlyRobbed"
	end
	return false, nil
end

function StealService.GetWalkSpeed(player: Player): number
	if (stunnedUntil[player.UserId] or 0) > os.clock() then
		return 0
	end

	local data = DataService.Get(player)
	local speed = data
		and Config.GetUpgradeValue(Config.GetUpgrade("speed"), data.Upgrades.speed)
		or Config.Carry.NormalWalkSpeed

	if carrying[player.UserId] then
		-- Carrying scales the speed upgrade down rather than flattening it, so
		-- investing in Speed still helps on the run home.
		local ratio = Config.Carry.WalkSpeed / Config.Carry.NormalWalkSpeed
		return speed * ratio
	end
	return speed
end

function StealService.ApplyWalkSpeed(player: Player)
	local humanoid = getHumanoid(player)
	if humanoid then
		humanoid.WalkSpeed = StealService.GetWalkSpeed(player)
	end
end

--[[ Carry rig ]]

local function attachToBack(player: Player, gooberId: string): Model?
	local character = player.Character
	local root = getRoot(player)
	if not character or not root then
		return nil
	end

	local model = GooberModel.Build(gooberId)
	if not model then
		return nil
	end
	GooberModel.AddLabel(model, false)

	local body = model.PrimaryPart :: BasePart
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Massless = true
			descendant.CanCollide = false
			descendant.Anchored = false
		end
	end

	model:PivotTo(root.CFrame * CFrame.new(0, 3.2, 0))

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = root
	weld.Part1 = body
	weld.Parent = body

	model.Parent = character
	return model
end

local function startCarrying(player: Player, gooberId: string, stolenFrom: number)
	local model = attachToBack(player, gooberId)
	if not model then
		return false
	end

	carrying[player.UserId] = {
		GooberId = gooberId,
		Model = model,
		StolenFrom = stolenFrom,
		Hits = 0,
	}

	-- Broadcast so every client can draw a chase marker. A steal nobody notices
	-- is a steal that generates no drama and no clip.
	local goober = Config.GetGoober(gooberId)
	alert:FireAllClients({
		Kind = "carryStarted",
		CarrierUserId = player.UserId,
		CarrierName = player.DisplayName,
		GooberName = goober.Name,
		RarityColor = Config.GetRarity(goober.Rarity).Color,
		RarityIndex = Config.GetRarityIndex(goober.Rarity),
	})

	StealService.ApplyWalkSpeed(player)
	return true
end

local function stopCarrying(player: Player)
	local held = carrying[player.UserId]
	if not held then
		return nil
	end
	if held.Model and held.Model.Parent then
		held.Model:Destroy()
	end
	carrying[player.UserId] = nil
	StealService.ApplyWalkSpeed(player)

	alert:FireAllClients({ Kind = "carryEnded", CarrierUserId = player.UserId })
	return held
end

--[[ Dropping ]]

local function dropAt(gooberId: string, ownerUserId: number, position: Vector3)
	local model = GooberModel.Build(gooberId)
	if not model then
		return
	end
	GooberModel.AddLabel(model, false)

	local body = model.PrimaryPart :: BasePart
	body.Anchored = true
	model:PivotTo(CFrame.new(position + Vector3.new(0, 2, 0)))

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "PickupPrompt"
	prompt.ActionText = "Grab"
	prompt.ObjectText = Config.GetGoober(gooberId).Name
	prompt.HoldDuration = 0.3
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Parent = body

	local world = workspace:FindFirstChild("World")
	model.Parent = world or workspace

	dropped[model] = {
		GooberId = gooberId,
		OwnerUserId = ownerUserId,
		ReturnAt = os.clock() + Config.Carry.DroppedReturnSeconds,
	}
end

-- Puts a goober back into a player's base, or drops it if they are gone or full.
local function returnToOwner(gooberId: string, ownerUserId: number, fallbackPosition: Vector3?)
	local owner = ownerUserId ~= 0 and Players:GetPlayerByUserId(ownerUserId) or nil
	if owner and DataService.IsLoaded(owner) and BaseService.CanAccept(owner, gooberId) then
		BaseService.Place(owner, gooberId)
		notify:FireClient(owner, {
			Kind = "recovered",
			Name = Config.GetGoober(gooberId).Name,
		})
		return
	end
	if fallbackPosition then
		dropAt(gooberId, ownerUserId, fallbackPosition)
	end
end

--[[ Stealing ]]

local function onSlotPrompt(pad: BasePart, player: Player)
	local baseModel = pad:FindFirstAncestorOfClass("Model")
	if not baseModel then
		return
	end

	local baseIndex = baseModel:GetAttribute("BaseIndex")
	local slotIndex = pad:GetAttribute("SlotIndex")
	local isVault = pad:GetAttribute("IsVault")
	if not baseIndex or not slotIndex then
		return
	end

	local owner = BaseService.GetOwner(baseIndex)
	if not owner then
		return
	end

	-- Owner interacting with their own pedestal moves it into the vault.
	if owner == player then
		if not isVault then
			BaseService.MoveToVault(player, slotIndex)
		end
		return
	end

	-- Vaulted goobers are simply not stealable. This is the floor that makes
	-- being robbed survivable rather than a reason to quit.
	if isVault then
		notify:FireClient(player, { Kind = "vaultProtected" })
		return
	end

	if carrying[player.UserId] then
		notify:FireClient(player, { Kind = "handsFull" })
		return
	end
	if (stunnedUntil[player.UserId] or 0) > os.clock() then
		return
	end
	if BaseService.IsLocked(baseIndex) then
		notify:FireClient(player, { Kind = "baseLocked" })
		return
	end

	local protected, reason = StealService.IsProtected(owner)
	if protected then
		notify:FireClient(player, { Kind = "protected", Reason = reason })
		return
	end

	local gooberId = BaseService.Remove(owner, slotIndex, false)
	if not gooberId then
		return
	end

	if not startCarrying(player, gooberId, owner.UserId) then
		-- Could not attach (character missing): put it straight back.
		BaseService.Place(owner, gooberId)
		return
	end

	robbedUntil[owner.UserId] = os.clock() + Config.Carry.RobbedImmunitySeconds
	local data = DataService.Get(owner)
	if data then
		data.TimesRobbed += 1
		DataService.MarkDirty(owner)
	end

	local goober = Config.GetGoober(gooberId)
	alert:FireClient(owner, {
		Kind = "robbed",
		ThiefName = player.DisplayName,
		ThiefUserId = player.UserId,
		GooberName = goober.Name,
		RarityColor = Config.GetRarity(goober.Rarity).Color,
	})
	notify:FireClient(player, { Kind = "stealing", Name = goober.Name })
end

local function onPickupPrompt(model: Model, player: Player)
	local entry = dropped[model]
	if not entry then
		return
	end
	if carrying[player.UserId] then
		notify:FireClient(player, { Kind = "handsFull" })
		return
	end

	dropped[model] = nil
	model:Destroy()
	startCarrying(player, entry.GooberId, entry.OwnerUserId)
end

--[[ Hitting ]]

local function onRequestHit(player: Player)
	local now = os.clock()
	if (lastHitAt[player.UserId] or 0) + Config.Carry.HitCooldownSeconds > now then
		return
	end
	if (stunnedUntil[player.UserId] or 0) > now then
		return
	end
	lastHitAt[player.UserId] = now

	local root = getRoot(player)
	if not root then
		return
	end

	-- The server picks the target. The client never names one.
	local best, bestDistance = nil, Config.Carry.HitRange
	for _, other in ipairs(Players:GetPlayers()) do
		if other ~= player and carrying[other.UserId] then
			local otherRoot = getRoot(other)
			if otherRoot then
				local distance = (otherRoot.Position - root.Position).Magnitude
				if distance <= bestDistance then
					best, bestDistance = other, distance
				end
			end
		end
	end

	if not best then
		notify:FireClient(player, { Kind = "missed" })
		return
	end

	local held = carrying[best.UserId]
	held.Hits += 1

	local data = DataService.Get(best)
	local grip = data and Config.GetUpgradeValue(Config.GetUpgrade("grip"), data.Upgrades.grip) or 1

	if held.Hits < grip then
		notify:FireClient(player, { Kind = "hit", Remaining = math.ceil(grip - held.Hits) })
		notify:FireClient(best, { Kind = "wasHit", AttackerName = player.DisplayName })
		return
	end

	-- Dropped: stun the carrier and leave the goober on the ground for anyone.
	local victimRoot = getRoot(best)
	local position = victimRoot and victimRoot.Position or Vector3.new(0, 10, 0)

	stopCarrying(best)
	stunnedUntil[best.UserId] = now + Config.Carry.StunSeconds
	StealService.ApplyWalkSpeed(best)
	task.delay(Config.Carry.StunSeconds, function()
		if best.Parent then
			StealService.ApplyWalkSpeed(best)
		end
	end)

	dropAt(held.GooberId, held.StolenFrom, position)

	notify:FireClient(player, { Kind = "knockedDown", TargetName = best.DisplayName })
	notify:FireClient(best, { Kind = "dropped", AttackerName = player.DisplayName })
end

--[[ Delivery ]]

local function checkDelivery(player: Player)
	local held = carrying[player.UserId]
	if not held then
		return
	end
	local root = getRoot(player)
	if not root then
		return
	end

	local myBase = BaseService.GetBaseIndex(player)
	if not myBase or BaseService.GetBaseIndexAtPosition(root.Position) ~= myBase then
		return
	end

	if not BaseService.CanAccept(player, held.GooberId) then
		notify:FireClient(player, { Kind = "noSlots" })
		return
	end

	local gooberId = held.GooberId
	local stolenFrom = held.StolenFrom
	stopCarrying(player)
	BaseService.Place(player, gooberId)

	local goober = Config.GetGoober(gooberId)
	if stolenFrom ~= 0 and stolenFrom ~= player.UserId then
		local data = DataService.Get(player)
		if data then
			data.TotalStolen += 1
			DataService.MarkDirty(player)
		end
	end

	notify:FireClient(player, {
		Kind = "delivered",
		Name = goober.Name,
		Income = goober.Income,
		RarityColor = Config.GetRarity(goober.Rarity).Color,
	})
end

--[[ Lifecycle ]]

function StealService.Start()
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "SlotPrompt" then
			onSlotPrompt(prompt.Parent :: BasePart, player)
		elseif prompt.Name == "PickupPrompt" then
			local model = prompt.Parent and prompt.Parent.Parent
			if model and model:IsA("Model") then
				onPickupPrompt(model, player)
			end
		end
	end)

	requestHit.OnServerEvent:Connect(onRequestHit)

	requestVault.OnServerEvent:Connect(function(player, slotIndex)
		if type(slotIndex) == "number" and slotIndex == slotIndex and slotIndex >= 1 then
			BaseService.MoveToVault(player, math.floor(slotIndex))
		end
	end)

	requestLock.OnServerEvent:Connect(function(player)
		BaseService.TryLock(player)
	end)

	Players.PlayerAdded:Connect(function(player)
		sessionStart[player.UserId] = os.clock()
		player.CharacterAdded:Connect(function()
			-- A fresh character never keeps what the old one was carrying.
			local held = carrying[player.UserId]
			if held then
				carrying[player.UserId] = nil
				returnToOwner(held.GooberId, held.StolenFrom, nil)
			end
			task.wait(0.4)
			StealService.ApplyWalkSpeed(player)
		end)
	end)

	Players.PlayerRemoving:Connect(function(player)
		-- Leaving mid-carry returns the goober to whoever owned it. It is never
		-- destroyed (that would let a thief grief by quitting) and never saved
		-- to the thief (that would be duplication).
		local held = carrying[player.UserId]
		if held then
			carrying[player.UserId] = nil
			local root = getRoot(player)
			returnToOwner(held.GooberId, held.StolenFrom, root and root.Position or nil)
		end
		stunnedUntil[player.UserId] = nil
		robbedUntil[player.UserId] = nil
		lastHitAt[player.UserId] = nil
		sessionStart[player.UserId] = nil
	end)

	-- Interaction sweep: deliveries and dropped-goober timeouts.
	local interval = 1 / Config.Tick.InteractionHz
	local accumulator = 0

	RunService.Heartbeat:Connect(function(dt)
		accumulator += dt
		if accumulator < interval then
			return
		end
		accumulator = 0

		for _, player in ipairs(Players:GetPlayers()) do
			checkDelivery(player)
		end

		local now = os.clock()
		for model, entry in pairs(dropped) do
			if not model.Parent then
				dropped[model] = nil
			elseif now >= entry.ReturnAt then
				local position = model.PrimaryPart and model.PrimaryPart.Position
				dropped[model] = nil
				model:Destroy()
				returnToOwner(entry.GooberId, entry.OwnerUserId, position)
			end
		end
	end)
end

return StealService
