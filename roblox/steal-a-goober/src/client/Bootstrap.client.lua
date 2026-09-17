--[[
	Client entry point.

	Everything here is presentation and input. The client asks for things and
	draws what it is told; it never decides what a player owns, earns or
	successfully steals. If a value matters, it came from the server.
]]

local CollectionService = game:GetService("CollectionService")
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local GooberModel = require(Shared.GooberModel)
local Remotes = require(Shared.Remotes)

local UI = script.Parent.UI
local Theme = require(UI.Theme)
local Toast = require(UI.Toast)
local HUD = require(UI.HUD)
local Shop = require(UI.Shop)
local Markers = require(script.Parent.Markers)

local player = Players.LocalPlayer

local stateChanged = Remotes.Get("StateChanged")
local notify = Remotes.Get("Notify")
local alert = Remotes.Get("Alert")
local requestHit = Remotes.Get("RequestHit")

--[[ Screen ]]

local screen = Instance.new("ScreenGui")
screen.Name = "GooberUI"
screen.ResetOnSpawn = false
screen.IgnoreGuiInset = true
screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
screen.Parent = player:WaitForChild("PlayerGui")

Toast.Init(screen)
Shop.Build(screen)
HUD.Build(screen, Shop.Toggle)
Markers.Start()

--[[ Server state ]]

stateChanged.OnClientEvent:Connect(function(state)
	HUD.SetState(state)
	Shop.SetState(state)
end)

notify.OnClientEvent:Connect(Toast.Handle)

alert.OnClientEvent:Connect(function(payload)
	if type(payload) ~= "table" then
		return
	end

	if payload.Kind == "carryStarted" then
		Markers.SetCarrier(
			payload.CarrierUserId,
			payload.CarrierName,
			payload.GooberName,
			payload.RarityColor,
			payload.RarityIndex
		)
		if payload.CarrierUserId == player.UserId then
			HUD.SetCarrying(payload.GooberName, payload.RarityColor)
		end
	elseif payload.Kind == "carryEnded" then
		Markers.ClearCarrier(payload.CarrierUserId)
		if payload.CarrierUserId == player.UserId then
			HUD.SetCarrying(nil)
		end
	elseif payload.Kind == "robbed" then
		-- Loudest message in the game: the owner has seconds to react.
		Toast.Show(
			string.format("%s IS STEALING YOUR %s -- STOP THEM!", payload.ThiefName:upper(), payload.GooberName:upper()),
			payload.RarityColor or Theme.Colors.Danger,
			5
		)
	end
end)

--[[ Input ]]

local function onHit(_, inputState: Enum.UserInputState)
	if inputState == Enum.UserInputState.Begin then
		requestHit:FireServer()
	end
	return Enum.ContextActionResult.Pass
end

-- One binding covers keyboard, gamepad and the on-screen touch button.
ContextActionService:BindAction("HitCarrier", onHit, true, Enum.KeyCode.F, Enum.KeyCode.ButtonX)
ContextActionService:SetTitle("HitCarrier", "HIT")

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.E then
		Shop.Toggle()
	end
end)

--[[ Per-frame presentation ]]

local spinAngle = 0

RunService.RenderStepped:Connect(function(dt)
	HUD.Step(dt)

	-- Spin every high-rarity halo. CollectionService hands us exactly the
	-- motors that exist, so this stays cheap no matter how big the map gets.
	spinAngle = (spinAngle + dt * 1.6) % (math.pi * 2)
	for _, motor in ipairs(CollectionService:GetTagged(GooberModel.SPIN_TAG)) do
		if motor:IsA("Motor6D") and motor.Part0 then
			motor.C1 = CFrame.Angles(spinAngle, 0, 0)
		end
	end
end)

print(string.format("[%s] client ready", Config.GameName))
