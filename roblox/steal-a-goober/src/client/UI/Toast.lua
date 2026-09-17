--[[
	Transient feedback.

	Every server action a player takes gets a visible response within a frame.
	Silence after a button press reads as a bug, and a player who thinks the
	game is broken leaves in the first minute -- which is the minute the
	discovery algorithm is watching most closely.
]]

local TweenService = game:GetService("TweenService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Format = require(Shared.Format)

local Theme = require(script.Parent.Theme)

local Toast = {}

local container: Frame

function Toast.Init(parent: ScreenGui)
	container = Instance.new("Frame")
	container.Name = "Toasts"
	container.AnchorPoint = Vector2.new(0.5, 1)
	container.Position = UDim2.new(0.5, 0, 1, -110)
	container.Size = UDim2.new(0, 420, 0, 260)
	container.BackgroundTransparency = 1
	container.Parent = parent

	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.VerticalAlignment = Enum.VerticalAlignment.Bottom
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	layout.Padding = UDim.new(0, 6)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = container
end

local order = 0

function Toast.Show(text: string, color: Color3?, duration: number?)
	if not container then
		return
	end

	order += 1

	local frame = Theme.Panel({
		Size = UDim2.new(1, 0, 0, 44),
		BackgroundTransparency = 0.08,
		LayoutOrder = order,
	})
	frame.Parent = container

	local label = Theme.Label({
		Size = UDim2.fromScale(1, 1),
		Text = text,
		TextColor3 = color or Theme.Colors.Text,
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = frame,
	})
	Theme.Padding(label, 8)

	-- Slide in.
	frame.Position = UDim2.new(0, 0, 0, 20)
	TweenService:Create(frame, TweenInfo.new(0.18, Enum.EasingStyle.Quad), {
		Position = UDim2.new(0, 0, 0, 0),
	}):Play()

	task.delay(duration or 2.6, function()
		if not frame.Parent then
			return
		end
		local fade = TweenService:Create(frame, TweenInfo.new(0.25), { BackgroundTransparency = 1 })
		TweenService:Create(label, TweenInfo.new(0.25), { TextTransparency = 1 }):Play()
		fade:Play()
		fade.Completed:Wait()
		frame:Destroy()
	end)
end

local symbol = Config.Currency.Symbol

-- Maps a server notification to a line of text. Kept in one place so the
-- server can stay terse and send a Kind rather than a prewritten string.
local MESSAGES: { [string]: (any) -> (string, Color3?, number?) } = {
	bought = function(d)
		return string.format("Bought %s  (+%s%s/s)", d.Name, symbol, Format.Short(d.Income)), d.RarityColor
	end,
	delivered = function(d)
		return string.format("Secured %s  (+%s%s/s)", d.Name, symbol, Format.Short(d.Income)), d.RarityColor
	end,
	stealing = function(d)
		return string.format("Stealing %s -- get it home!", d.Name), Theme.Colors.Warn, 3.2
	end,
	replaced = function(d)
		return string.format("%s replaced your %s", d.Name, d.ReplacedName), Theme.Colors.Accent, 3
	end,
	recovered = function(d)
		return string.format("%s came back to you", d.Name), Theme.Colors.Good
	end,
	upgraded = function(d)
		return string.format("%s  Lv %d", d.Name, d.Level), Theme.Colors.Accent
	end,
	slotBought = function(d)
		return string.format("Pedestal unlocked  (%d total)", d.Slots), Theme.Colors.Accent
	end,
	vaulted = function(d)
		return string.format("%s is vaulted -- nobody can take it", d.Name), Theme.Colors.Warn
	end,
	rebirth = function(d)
		return string.format("%s rebirthed!  x%.2f income", d.PlayerName, d.Multiplier), Theme.Colors.Warn, 4
	end,
	rareSpawn = function(d)
		return string.format("%s just pulled a %s %s", d.PlayerName, d.RarityName, d.GooberName), d.RarityColor, 4
	end,
	hit = function(d)
		return string.format("Hit! %d more to make them drop it", d.Remaining), Theme.Colors.Warn, 1.6
	end,
	wasHit = function(d)
		return string.format("%s is hitting you -- run!", d.AttackerName), Theme.Colors.Danger, 2
	end,
	knockedDown = function(d)
		return string.format("You dropped %s's haul!", d.TargetName), Theme.Colors.Good, 3
	end,
	dropped = function(d)
		return string.format("%s knocked it out of your hands", d.AttackerName), Theme.Colors.Danger, 3
	end,
	missed = function()
		return "Nothing in range", Theme.Colors.TextDim, 1.2
	end,
	poor = function(d)
		return string.format("Need %s%s more", symbol, Format.Short(d.Needed)), Theme.Colors.Danger, 1.8
	end,
	noSlots = function()
		return "No free pedestals -- buy another slot", Theme.Colors.Danger, 2.4
	end,
	handsFull = function()
		return "You're already carrying something", Theme.Colors.Warn, 1.8
	end,
	maxed = function(d)
		return string.format("%s is maxed out", d.Name), Theme.Colors.Warn
	end,
	baseLocked = function()
		return "That base is locked", Theme.Colors.Danger, 1.8
	end,
	vaultProtected = function()
		return "Vaulted -- can't be stolen", Theme.Colors.Warn, 1.8
	end,
	vaultFull = function()
		return "Vault is full -- rebirth for more room", Theme.Colors.Warn, 2.4
	end,
	protected = function(d)
		return d.Reason == "new" and "That player is still new -- leave them alone" or "They were just robbed",
			Theme.Colors.Warn,
			2.4
	end,
	notYourConveyor = function()
		return "That's not your conveyor", Theme.Colors.TextDim, 1.6
	end,
	locked = function(d)
		return string.format("Base locked for %ds (income halved)", d.Seconds), Theme.Colors.Accent, 2.4
	end,
	lockCooldown = function(d)
		return string.format("Lock ready in %s", Format.Time(d.Seconds)), Theme.Colors.TextDim, 2
	end,
}

function Toast.Handle(payload)
	if type(payload) ~= "table" then
		return
	end
	local handler = MESSAGES[payload.Kind]
	if not handler then
		return
	end
	local text, color, duration = handler(payload)
	Toast.Show(text, color, duration)
end

return Toast
