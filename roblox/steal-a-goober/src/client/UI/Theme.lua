--[[
	Shared look and small constructors.

	Kept deliberately plain and high-contrast: this genre is played heavily on
	phones, and anything subtle disappears at that size. Every touch target here
	is at least 44px because a button a thumb cannot hit is a button that does
	not exist.
]]

local Theme = {}

Theme.Colors = {
	Panel = Color3.fromRGB(22, 24, 34),
	PanelLight = Color3.fromRGB(34, 37, 50),
	Stroke = Color3.fromRGB(60, 65, 86),
	Text = Color3.fromRGB(240, 242, 250),
	TextDim = Color3.fromRGB(150, 156, 178),
	Accent = Color3.fromRGB(120, 200, 255),
	Cash = Color3.fromRGB(120, 235, 150),
	Danger = Color3.fromRGB(255, 92, 110),
	Warn = Color3.fromRGB(255, 200, 80),
	Good = Color3.fromRGB(110, 230, 140),
}

Theme.Font = Enum.Font.GothamBold
Theme.FontRegular = Enum.Font.Gotham

function Theme.Corner(parent: Instance, radius: number?)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius or 10)
	corner.Parent = parent
	return corner
end

function Theme.Stroke(parent: Instance, color: Color3?, thickness: number?)
	local stroke = Instance.new("UIStroke")
	stroke.Color = color or Theme.Colors.Stroke
	stroke.Thickness = thickness or 1.5
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = parent
	return stroke
end

function Theme.Padding(parent: Instance, pixels: number)
	local padding = Instance.new("UIPadding")
	padding.PaddingTop = UDim.new(0, pixels)
	padding.PaddingBottom = UDim.new(0, pixels)
	padding.PaddingLeft = UDim.new(0, pixels)
	padding.PaddingRight = UDim.new(0, pixels)
	padding.Parent = parent
	return padding
end

function Theme.Panel(props: { [string]: any }?): Frame
	local frame = Instance.new("Frame")
	frame.BackgroundColor3 = Theme.Colors.Panel
	frame.BorderSizePixel = 0
	if props then
		for key, value in pairs(props) do
			(frame :: any)[key] = value
		end
	end
	Theme.Corner(frame, 12)
	Theme.Stroke(frame)
	return frame
end

function Theme.Label(props: { [string]: any }?): TextLabel
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Font = Theme.Font
	label.TextColor3 = Theme.Colors.Text
	label.TextScaled = true
	label.TextXAlignment = Enum.TextXAlignment.Left
	if props then
		for key, value in pairs(props) do
			(label :: any)[key] = value
		end
	end
	return label
end

function Theme.Button(props: { [string]: any }?): TextButton
	local button = Instance.new("TextButton")
	button.BackgroundColor3 = Theme.Colors.PanelLight
	button.BorderSizePixel = 0
	button.Font = Theme.Font
	button.TextColor3 = Theme.Colors.Text
	button.TextScaled = true
	button.AutoButtonColor = true
	if props then
		for key, value in pairs(props) do
			(button :: any)[key] = value
		end
	end
	Theme.Corner(button, 10)
	Theme.Stroke(button)
	return button
end

return Theme
