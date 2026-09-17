--[[
	The persistent heads-up display.

	Priority order on screen is deliberate: cash, then income per second, then
	everything else. Income per second is the number this genre is actually
	about -- it is the score, the goal and the reason to steal -- so it is never
	more than a glance away.
]]

local TweenService = game:GetService("TweenService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Format = require(Shared.Format)
local Remotes = require(Shared.Remotes)

local Theme = require(script.Parent.Theme)

local HUD = {}

local requestLock = Remotes.Get("RequestLock")
local requestHit = Remotes.Get("RequestHit")

local refs = {}
local state = nil
local displayedCash = 0

function HUD.ComputeIncome(current): number
	if not current then
		return 0
	end
	local raw = 0
	for _, entry in ipairs(current.Goobers) do
		local goober = Config.GetGoober(entry.Id)
		if goober then
			raw += goober.Income
		end
	end
	local payout = Config.GetUpgradeValue(Config.GetUpgrade("income"), current.Upgrades.income)
	return raw * payout * current.Multiplier
end

function HUD.Build(parent: ScreenGui, onOpenShop: () -> ())
	--[[ Top-left stat stack ]]

	local stats = Theme.Panel({
		Name = "Stats",
		Position = UDim2.new(0, 14, 0, 14),
		Size = UDim2.new(0, 260, 0, 118),
		BackgroundTransparency = 0.12,
		Parent = parent,
	})
	Theme.Padding(stats, 12)

	local statList = Instance.new("UIListLayout")
	statList.Padding = UDim.new(0, 2)
	statList.SortOrder = Enum.SortOrder.LayoutOrder
	statList.Parent = stats

	refs.Cash = Theme.Label({
		Size = UDim2.new(1, 0, 0, 40),
		Text = Config.Currency.Symbol .. "0",
		TextColor3 = Theme.Colors.Cash,
		LayoutOrder = 1,
		Parent = stats,
	})

	refs.Income = Theme.Label({
		Size = UDim2.new(1, 0, 0, 26),
		Text = Config.Currency.Symbol .. "0/s",
		TextColor3 = Theme.Colors.Text,
		LayoutOrder = 2,
		Parent = stats,
	})

	refs.Detail = Theme.Label({
		Size = UDim2.new(1, 0, 0, 20),
		Text = "",
		TextColor3 = Theme.Colors.TextDim,
		Font = Theme.FontRegular,
		LayoutOrder = 3,
		Parent = stats,
	})

	--[[ Bottom action bar ]]

	local bar = Instance.new("Frame")
	bar.Name = "ActionBar"
	bar.AnchorPoint = Vector2.new(0.5, 1)
	bar.Position = UDim2.new(0.5, 0, 1, -14)
	bar.Size = UDim2.new(0, 460, 0, 62)
	bar.BackgroundTransparency = 1
	bar.Parent = parent

	local barLayout = Instance.new("UIListLayout")
	barLayout.FillDirection = Enum.FillDirection.Horizontal
	barLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	barLayout.VerticalAlignment = Enum.VerticalAlignment.Center
	barLayout.Padding = UDim.new(0, 8)
	barLayout.SortOrder = Enum.SortOrder.LayoutOrder
	barLayout.Parent = bar

	local shopButton = Theme.Button({
		Size = UDim2.new(0, 132, 1, 0),
		Text = "SHOP",
		BackgroundColor3 = Theme.Colors.PanelLight,
		LayoutOrder = 1,
		Parent = bar,
	})
	shopButton.Activated:Connect(onOpenShop)

	local lockButton = Theme.Button({
		Size = UDim2.new(0, 132, 1, 0),
		Text = "LOCK BASE",
		BackgroundColor3 = Theme.Colors.PanelLight,
		LayoutOrder = 2,
		Parent = bar,
	})
	lockButton.Activated:Connect(function()
		requestLock:FireServer()
	end)

	-- Hit is on screen for touch players and bound to a key elsewhere. It is
	-- big and red because it is the only action with a time limit attached.
	local hitButton = Theme.Button({
		Size = UDim2.new(0, 168, 1, 0),
		Text = "HIT  (F)",
		BackgroundColor3 = Theme.Colors.Danger,
		LayoutOrder = 3,
		Parent = bar,
	})
	hitButton.Activated:Connect(function()
		requestHit:FireServer()
	end)
	refs.HitButton = hitButton

	--[[ Carry banner: shown only while carrying ]]

	refs.CarryBanner = Theme.Panel({
		Name = "CarryBanner",
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 14),
		Size = UDim2.new(0, 420, 0, 52),
		BackgroundColor3 = Theme.Colors.Danger,
		BackgroundTransparency = 0.15,
		Visible = false,
		Parent = parent,
	})
	refs.CarryLabel = Theme.Label({
		Size = UDim2.fromScale(1, 1),
		Text = "",
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = refs.CarryBanner,
	})
	Theme.Padding(refs.CarryLabel, 8)

	return HUD
end

function HUD.SetState(newState)
	state = newState
	HUD.Refresh()
end

function HUD.Refresh()
	if not state or not refs.Cash then
		return
	end

	refs.Income.Text = string.format(
		"%s%s/s",
		Config.Currency.Symbol,
		Format.Short(HUD.ComputeIncome(state))
	)

	local used = 0
	local vaulted = 0
	for _, entry in ipairs(state.Goobers) do
		if entry.Vault then
			vaulted += 1
		else
			used += 1
		end
	end

	refs.Detail.Text = string.format(
		"Slots %d/%d   Vault %d/%d   Rebirth %d (x%.2f)",
		used,
		state.Slots,
		vaulted,
		state.VaultSlots,
		state.Rebirths,
		state.Multiplier
	)
end

-- Counting the cash up rather than snapping it is the cheapest possible
-- dopamine, and it is why idle games feel good at rest.
function HUD.Step(dt: number)
	if not state or not refs.Cash then
		return
	end
	local target = state.Cash
	if math.abs(target - displayedCash) < 1 then
		displayedCash = target
	else
		displayedCash += (target - displayedCash) * math.min(1, dt * 6)
	end
	refs.Cash.Text = Config.Currency.Symbol .. Format.Short(displayedCash)
end

function HUD.SetCarrying(gooberName: string?, color: Color3?)
	if not refs.CarryBanner then
		return
	end
	if not gooberName then
		refs.CarryBanner.Visible = false
		return
	end
	refs.CarryBanner.Visible = true
	refs.CarryLabel.Text = string.format("CARRYING %s -- get to your base!", gooberName:upper())
	refs.CarryBanner.BackgroundColor3 = color or Theme.Colors.Danger

	TweenService:Create(
		refs.CarryBanner,
		TweenInfo.new(0.5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true),
		{ BackgroundTransparency = 0.4 }
	):Play()
end

return HUD
