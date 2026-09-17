--[[
	Builds the visual for a goober.

	One builder used by the conveyor, the carry rig, the pedestals and dropped
	goobers, so a goober looks identical everywhere it appears. That consistency
	is what lets a player recognise a Divine from across the map and decide to
	chase someone -- recognisability at distance is a gameplay feature here, not
	a cosmetic one.

	Everything is generated from primitives: no asset IDs, nothing to pay for,
	and nothing that can be moderated for using someone else's model.
]]

local CollectionService = game:GetService("CollectionService")

local Config = require(script.Parent.Config)
local Format = require(script.Parent.Format)

local GooberModel = {}

GooberModel.SPIN_TAG = "GooberHaloMotor"

local function part(props): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for key, value in pairs(props) do
		(p :: any)[key] = value
	end
	return p
end

-- Higher rarities get progressively louder silhouettes: more mass, stronger
-- glow, a halo at the top end. A player should be able to tell what someone is
-- carrying before they can read the label.
function GooberModel.Build(gooberId: string): Model?
	local goober = Config.GetGoober(gooberId)
	if not goober then
		return nil
	end

	local rarity = Config.GetRarity(goober.Rarity)
	local tier = Config.GetRarityIndex(goober.Rarity)

	local model = Instance.new("Model")
	model.Name = goober.Id
	model:SetAttribute("GooberId", goober.Id)
	model:SetAttribute("Rarity", goober.Rarity)

	local body = part({
		Name = "Body",
		Shape = Enum.PartType.Ball,
		Size = Vector3.one * (3 + tier * 0.22),
		Color = goober.Color,
		Material = tier >= 5 and Enum.Material.Neon or Enum.Material.SmoothPlastic,
		Parent = model,
	})
	model.PrimaryPart = body

	-- Eyes, because a face is what makes it read as a creature rather than a
	-- ball, and "creature you can steal" is the entire pitch.
	for _, side in ipairs({ -0.62, 0.62 }) do
		part({
			Name = "Eye",
			Shape = Enum.PartType.Ball,
			Size = Vector3.one * 0.72,
			Color = Color3.new(1, 1, 1),
			Material = Enum.Material.SmoothPlastic,
			CFrame = body.CFrame * CFrame.new(side, 0.35, -body.Size.X / 2 + 0.2),
			Parent = model,
		})
		part({
			Name = "Pupil",
			Shape = Enum.PartType.Ball,
			Size = Vector3.one * 0.34,
			Color = Color3.new(0.05, 0.05, 0.05),
			Material = Enum.Material.SmoothPlastic,
			CFrame = body.CFrame * CFrame.new(side, 0.35, -body.Size.X / 2 - 0.02),
			Parent = model,
		})
	end

	-- Rarity glow.
	if tier >= 4 then
		local light = Instance.new("PointLight")
		light.Color = rarity.Color
		light.Range = 8 + tier * 1.5
		light.Brightness = 0.6 + tier * 0.25
		light.Parent = body
	end

	-- Weld the fixed parts to the body so the model moves as one unit.
	for _, child in ipairs(model:GetChildren()) do
		if child:IsA("BasePart") and child ~= body then
			local weld = Instance.new("WeldConstraint")
			weld.Part0 = body
			weld.Part1 = child
			weld.Parent = child
			child.Anchored = false
		end
	end

	-- Halo for the top tiers: the "post this in the group chat" signal.
	--
	-- Driven by a Motor6D rather than a weld, because the halo spins. Setting
	-- CFrame directly on a welded part fights the physics solver and jitters;
	-- animating a Motor6D's C1 is the supported way to move one part relative
	-- to another, and it keeps working while the whole model is being carried.
	if tier >= 7 then
		local halo = part({
			Name = "Halo",
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(0.3, 5.2, 5.2),
			Color = rarity.Color,
			Material = Enum.Material.Neon,
			Transparency = 0.25,
			Anchored = false,
			Parent = model,
		})

		local motor = Instance.new("Motor6D")
		motor.Name = "HaloMotor"
		motor.Part0 = body
		motor.Part1 = halo
		motor.C0 = CFrame.new(0, 2.6, 0) * CFrame.Angles(0, 0, math.rad(90))
		motor.Parent = body

		-- Tagged so clients can find every halo in O(tagged) rather than
		-- walking the whole workspace once a frame.
		CollectionService:AddTag(motor, GooberModel.SPIN_TAG)
	end

	return model
end

function GooberModel.AddLabel(model: Model, showPrice: boolean)
	local goober = Config.GetGoober(model:GetAttribute("GooberId"))
	local rarity = Config.GetRarity(goober.Rarity)
	local body = model.PrimaryPart
	if not body then
		return
	end

	local gui = Instance.new("BillboardGui")
	gui.Name = "Info"
	gui.Size = UDim2.fromScale(14, 5)
	gui.StudsOffsetWorldSpace = Vector3.new(0, 4, 0)
	gui.MaxDistance = 220
	gui.Parent = body

	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = gui

	local function line(text: string, color: Color3, height: number, order: number)
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, height)
		label.BackgroundTransparency = 1
		label.Font = Enum.Font.GothamBold
		label.Text = text
		label.TextColor3 = color
		label.TextScaled = true
		label.TextStrokeTransparency = 0.35
		label.LayoutOrder = order
		label.Parent = gui
		return label
	end

	line(rarity.Name:upper(), rarity.Color, 0.26, 1)
	line(goober.Name, Color3.new(1, 1, 1), 0.34, 2)
	line(
		string.format("%s%s/s", Config.Currency.Symbol, Format.Short(goober.Income)),
		Color3.fromRGB(150, 255, 170),
		0.24,
		3
	)
	if showPrice then
		line(
			string.format("Buy  %s%s", Config.Currency.Symbol, Format.Short(Config.GetGooberPrice(goober))),
			Color3.fromRGB(255, 220, 120),
			0.24,
			4
		)
	end
end

return GooberModel
