--[[
	Upgrade panel.

	Every row states what the upgrade does in plain words and what the next
	level actually gives you. "Luck +0.14" means nothing to a ten year old;
	"better goobers appear" does. Opaque upgrade menus are a silent retention
	leak -- players who cannot tell what a button does stop pressing buttons.
]]

local TweenService = game:GetService("TweenService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Format = require(Shared.Format)
local Remotes = require(Shared.Remotes)

local Theme = require(script.Parent.Theme)

local Shop = {}

local requestUpgrade = Remotes.Get("RequestUpgrade")
local requestBuySlot = Remotes.Get("RequestBuySlot")
local requestRebirth = Remotes.Get("RequestRebirth")

local panel: Frame
local rows = {}
local slotRow
local rebirthRow
local state = nil
local isOpen = false

local function makeRow(parent: Instance, order: number)
	local row = Theme.Panel({
		Size = UDim2.new(1, 0, 0, 74),
		BackgroundColor3 = Theme.Colors.PanelLight,
		LayoutOrder = order,
		Parent = parent,
	})
	Theme.Padding(row, 10)

	local title = Theme.Label({
		Size = UDim2.new(0.62, 0, 0, 22),
		Position = UDim2.fromOffset(0, 0),
		Text = "",
		Parent = row,
	})

	local description = Theme.Label({
		Size = UDim2.new(0.62, 0, 0, 18),
		Position = UDim2.fromOffset(0, 24),
		Text = "",
		TextColor3 = Theme.Colors.TextDim,
		Font = Theme.FontRegular,
		Parent = row,
	})

	local effect = Theme.Label({
		Size = UDim2.new(0.62, 0, 0, 16),
		Position = UDim2.fromOffset(0, 42),
		Text = "",
		TextColor3 = Theme.Colors.Accent,
		Font = Theme.FontRegular,
		Parent = row,
	})

	local button = Theme.Button({
		AnchorPoint = Vector2.new(1, 0.5),
		Position = UDim2.new(1, 0, 0.5, 0),
		Size = UDim2.new(0, 132, 0, 48),
		Text = "",
		BackgroundColor3 = Theme.Colors.Accent,
		TextColor3 = Color3.fromRGB(12, 16, 24),
		Parent = row,
	})

	return { Frame = row, Title = title, Description = description, Effect = effect, Button = button }
end

function Shop.Build(parent: ScreenGui)
	panel = Theme.Panel({
		Name = "Shop",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(0.5, 0, 0.5, 0),
		Size = UDim2.new(0, 560, 0, 560),
		BackgroundTransparency = 0.03,
		Visible = false,
		Parent = parent,
	})
	Theme.Padding(panel, 16)

	Theme.Label({
		Size = UDim2.new(1, -50, 0, 34),
		Text = "UPGRADES",
		Parent = panel,
	})

	local close = Theme.Button({
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, 0, 0, 0),
		Size = UDim2.fromOffset(44, 44),
		Text = "X",
		BackgroundColor3 = Theme.Colors.Danger,
		Parent = panel,
	})
	close.Activated:Connect(function()
		Shop.SetOpen(false)
	end)

	local scroll = Instance.new("ScrollingFrame")
	scroll.Position = UDim2.fromOffset(0, 46)
	scroll.Size = UDim2.new(1, 0, 1, -46)
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.ScrollBarThickness = 5
	scroll.ScrollBarImageColor3 = Theme.Colors.Stroke
	scroll.CanvasSize = UDim2.new()
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.Parent = panel

	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 8)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = scroll

	for index, upgrade in ipairs(Config.Upgrades) do
		local row = makeRow(scroll, index)
		row.Title.Text = upgrade.Name
		row.Description.Text = upgrade.Description
		row.Button.Activated:Connect(function()
			requestUpgrade:FireServer(upgrade.Id)
		end)
		rows[upgrade.Id] = row
	end

	slotRow = makeRow(scroll, 90)
	slotRow.Title.Text = "Pedestal Slot"
	slotRow.Description.Text = "Room for one more goober at your base."
	slotRow.Button.Activated:Connect(function()
		requestBuySlot:FireServer()
	end)

	rebirthRow = makeRow(scroll, 99)
	rebirthRow.Title.Text = "REBIRTH"
	rebirthRow.Description.Text = "Reset cash, slots and upgrades for permanent income. Vaulted goobers are kept."
	rebirthRow.Button.BackgroundColor3 = Theme.Colors.Warn
	rebirthRow.Button.Activated:Connect(function()
		requestRebirth:FireServer()
	end)

	return Shop
end

function Shop.SetOpen(open: boolean)
	if not panel then
		return
	end
	isOpen = open
	panel.Visible = open
	if open then
		panel.Size = UDim2.new(0, 520, 0, 520)
		TweenService:Create(panel, TweenInfo.new(0.16, Enum.EasingStyle.Back), {
			Size = UDim2.new(0, 560, 0, 560),
		}):Play()
		Shop.Refresh()
	end
end

function Shop.Toggle()
	Shop.SetOpen(not isOpen)
end

function Shop.SetState(newState)
	state = newState
	if isOpen then
		Shop.Refresh()
	end
end

local function setButton(row, cost: number?, affordable: boolean, maxedText: string?)
	if not cost then
		row.Button.Text = maxedText or "MAX"
		row.Button.BackgroundColor3 = Theme.Colors.Stroke
		row.Button.TextColor3 = Theme.Colors.TextDim
		return
	end
	row.Button.Text = Config.Currency.Symbol .. Format.Short(cost)
	row.Button.BackgroundColor3 = affordable and Theme.Colors.Accent or Theme.Colors.Stroke
	row.Button.TextColor3 = affordable and Color3.fromRGB(12, 16, 24) or Theme.Colors.TextDim
end

function Shop.Refresh()
	if not state or not panel then
		return
	end

	for _, upgrade in ipairs(Config.Upgrades) do
		local row = rows[upgrade.Id]
		local level = state.Upgrades[upgrade.Id]
		local cost = Config.GetUpgradeCost(upgrade, level)

		row.Title.Text = string.format("%s  Lv %d", upgrade.Name, level)

		local current = Config.GetUpgradeValue(upgrade, level)
		if cost then
			local next_ = Config.GetUpgradeValue(upgrade, level + 1)
			row.Effect.Text = string.format("%.2f -> %.2f%s", current, next_, upgrade.ValueSuffix)
		else
			row.Effect.Text = string.format("%.2f%s", current, upgrade.ValueSuffix)
		end

		setButton(row, cost, cost ~= nil and state.Cash >= cost)
	end

	local slotCost = Config.GetSlotCost(state.Slots)
	slotRow.Title.Text = string.format("Pedestal Slot  (%d/%d)", state.Slots, Config.Base.MaxSlots)
	slotRow.Effect.Text = slotCost and string.format("%d -> %d slots", state.Slots, state.Slots + 1) or "All slots owned"
	setButton(slotRow, slotCost, slotCost ~= nil and state.Cash >= slotCost)

	local rebirthCost = Config.GetRebirthCost(state.Rebirths)
	rebirthRow.Title.Text = string.format("REBIRTH  (%d)", state.Rebirths)
	rebirthRow.Effect.Text = string.format(
		"x%.2f -> x%.2f income    Vault %d -> %d",
		Config.GetRebirthMultiplier(state.Rebirths),
		Config.GetRebirthMultiplier(state.Rebirths + 1),
		Config.GetVaultSlots(state.Rebirths),
		Config.GetVaultSlots(state.Rebirths + 1)
	)
	setButton(rebirthRow, rebirthCost, state.Cash >= rebirthCost)
	if state.Cash >= rebirthCost then
		rebirthRow.Button.BackgroundColor3 = Theme.Colors.Warn
		rebirthRow.Button.TextColor3 = Color3.fromRGB(12, 16, 24)
	end
end

return Shop
