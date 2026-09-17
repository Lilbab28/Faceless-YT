--[[
	Builds the whole map from Config at runtime.

	Generating in code rather than modeling means rebalancing (more slots, a
	bigger ring, another base) is a config edit instead of an afternoon in
	Studio. It also keeps the place file small, which keeps join times fast --
	and join time is the first thing that costs you a player.
]]

local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)

local WorldBuilder = {}

local function makePart(props: { [string]: any }): Part
	local part = Instance.new("Part")
	part.Anchored = true
	part.Material = Enum.Material.SmoothPlastic
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	for key, value in pairs(props) do
		(part :: any)[key] = value
	end
	return part
end

local function makeBillboard(parent: BasePart, offsetY: number, scale: Vector2): TextLabel
	local gui = Instance.new("BillboardGui")
	gui.Size = UDim2.fromScale(scale.X, scale.Y)
	gui.StudsOffsetWorldSpace = Vector3.new(0, offsetY, 0)
	gui.AlwaysOnTop = false
	gui.MaxDistance = 300
	gui.Parent = parent

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.Text = ""
	label.TextColor3 = Color3.new(1, 1, 1)
	label.TextScaled = true
	label.TextStrokeTransparency = 0.35
	label.TextStrokeColor3 = Color3.new(0, 0, 0)
	label.Parent = gui

	return label
end

--[[ Pedestals ]]

-- Pedestal positions: two rows facing the plaza, filled left to right so
-- unlocking a slot visibly extends the row the player already sees.
local function pedestalOffset(index: number): Vector3
	local perRow = Config.Base.MaxSlots // 2
	local row = (index - 1) // perRow
	local column = (index - 1) % perRow
	local spacing = Config.Base.Size.X / (perRow + 1)
	return Vector3.new(
		-Config.Base.Size.X / 2 + spacing * (column + 1),
		1.5,
		-6 + row * 14
	)
end

local function buildPedestal(index: number, origin: Vector3, isVault: boolean, parent: Model)
	local offset = isVault
		and Vector3.new(-Config.Base.Size.X / 2 + 8 + (index - 1) * 8, 1.5, Config.Base.Size.Z / 2 - 10)
		or pedestalOffset(index)

	local pad = makePart({
		Name = isVault and "VaultPedestal" or "Pedestal",
		Size = Vector3.new(6, 1, 6),
		Position = origin + offset,
		Color = isVault and Color3.fromRGB(255, 200, 80) or Color3.fromRGB(70, 74, 92),
		Material = isVault and Enum.Material.Neon or Enum.Material.Metal,
		Parent = parent,
	})
	pad:SetAttribute("SlotIndex", index)
	pad:SetAttribute("IsVault", isVault)
	pad:SetAttribute("Locked", false)

	-- Shows either the goober's name+income, or the cost to unlock the slot.
	local label = makeBillboard(pad, 4.5, Vector2.new(12, 3))
	label.Name = "SlotLabel"

	-- Prompt used both for stealing (other players) and vaulting (the owner).
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "SlotPrompt"
	prompt.ActionText = "Steal"
	prompt.ObjectText = "Goober"
	prompt.HoldDuration = 1.2 -- long enough that the owner can react
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Enabled = false
	prompt.Parent = pad

	return pad
end

local function buildBase(index: number, parent: Folder): Model
	local origin = Config.GetBaseOrigin(index)
	local size = Config.Base.Size

	local model = Instance.new("Model")
	model.Name = "Base" .. index
	model:SetAttribute("BaseIndex", index)
	model:SetAttribute("OwnerUserId", 0)
	model:SetAttribute("Locked", false)
	model:SetAttribute("Heat", 0)

	local floor = makePart({
		Name = "Floor",
		Size = size,
		Position = origin,
		Color = Color3.fromRGB(58, 62, 78),
		Material = Enum.Material.Slate,
		Parent = model,
	})
	model.PrimaryPart = floor

	-- Owner nameplate, floating above the base and readable from the plaza.
	local sign = makePart({
		Name = "Sign",
		Size = Vector3.new(size.X * 0.7, 0.5, 1),
		Position = origin + Vector3.new(0, 16, size.Z / 2 - 2),
		Transparency = 1,
		CanCollide = false,
		Parent = model,
	})
	local nameLabel = makeBillboard(sign, 0, Vector2.new(26, 5))
	nameLabel.Name = "OwnerLabel"
	nameLabel.Text = "Empty Base"

	-- Heat glow: intensity is driven by income/sec, so the richest base is
	-- visibly the most attractive target. Rubber-banding without punishing.
	makePart({
		Name = "HeatGlow",
		Size = Vector3.new(size.X, 0.4, size.Z),
		Position = origin + Vector3.new(0, 0.7, 0),
		Color = Color3.fromRGB(255, 90, 60),
		Material = Enum.Material.Neon,
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		Parent = model,
	})

	-- Walls with a single entrance gap facing the plaza, so there is exactly
	-- one approach to watch and one to sneak through.
	local halfX, halfZ = size.X / 2, size.Z / 2
	local wallColor = Color3.fromRGB(90, 96, 120)
	for _, spec in ipairs({
		{ Vector3.new(halfX, 5, 0), Vector3.new(1.5, 10, size.Z) },
		{ Vector3.new(-halfX, 5, 0), Vector3.new(1.5, 10, size.Z) },
		{ Vector3.new(0, 5, -halfZ), Vector3.new(size.X, 10, 1.5) },
		{ Vector3.new(-halfX / 2 - 8, 5, halfZ), Vector3.new(size.X / 2 - 8, 10, 1.5) },
		{ Vector3.new(halfX / 2 + 8, 5, halfZ), Vector3.new(size.X / 2 - 8, 10, 1.5) },
	}) do
		makePart({
			Name = "Wall",
			Size = spec[2],
			Position = origin + spec[1],
			Color = wallColor,
			Parent = model,
		})
	end

	-- Lock barrier fills the entrance gap while the base is locked.
	makePart({
		Name = "LockBarrier",
		Size = Vector3.new(32, 10, 1.5),
		Position = origin + Vector3.new(0, 5, halfZ),
		Color = Color3.fromRGB(120, 200, 255),
		Material = Enum.Material.ForceField,
		Transparency = 1,
		CanCollide = false,
		Parent = model,
	})

	local pedestals = Instance.new("Folder")
	pedestals.Name = "Pedestals"
	pedestals.Parent = model
	for slot = 1, Config.Base.MaxSlots do
		buildPedestal(slot, origin, false, model).Parent = pedestals
	end

	local vault = Instance.new("Folder")
	vault.Name = "Vault"
	vault.Parent = model
	for slot = 1, Config.Base.MaxVaultSlots do
		buildPedestal(slot, origin, true, model).Parent = vault
	end

	-- Vault platform, visually distinct so "this is the safe bit" reads at a
	-- glance without a tutorial.
	makePart({
		Name = "VaultFloor",
		Size = Vector3.new(size.X - 8, 0.6, 12),
		Position = origin + Vector3.new(0, 1.1, halfZ - 10),
		Color = Color3.fromRGB(120, 96, 40),
		Material = Enum.Material.DiamondPlate,
		Parent = model,
	})

	-- Each base has its own conveyor. Buying happens at home (safe), stealing
	-- happens away (dangerous) -- that split is what makes leaving the base a
	-- decision rather than a chore, and it makes the Luck upgrade personal.
	makePart({
		Name = "Conveyor",
		Size = Vector3.new(size.X - 20, 1.5, 10),
		Position = origin + Vector3.new(0, 2.5, -halfZ + 9),
		Color = Color3.fromRGB(86, 90, 112),
		Material = Enum.Material.Metal,
		Parent = model,
	})

	makePart({
		Name = "ConveyorSpawn",
		Size = Vector3.new(6, 1, 6),
		Position = origin + Vector3.new(0, 3.5, -halfZ + 9),
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		Parent = model,
	})

	-- Drop-off zone: walk in carrying a goober and it places automatically.
	makePart({
		Name = "DropZone",
		Size = Vector3.new(size.X - 6, 1, size.Z - 6),
		Position = origin + Vector3.new(0, 1.2, 0),
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		Parent = model,
	})

	model.Parent = parent
	return model
end

--[[ Plaza ]]

local function buildPlaza(parent: Folder)
	local plaza = Instance.new("Model")
	plaza.Name = "Plaza"

	makePart({
		Name = "Floor",
		Size = Vector3.new(150, 2, 150),
		Position = Vector3.new(0, 0, 0),
		Color = Color3.fromRGB(44, 46, 58),
		Material = Enum.Material.Concrete,
		Parent = plaza,
	})

	-- The conveyor is the shop. Goobers appear here and anyone can buy them,
	-- which means the plaza is where players meet -- and where they get robbed
	-- on the way home.
	makePart({
		Name = "Conveyor",
		Size = Vector3.new(90, 1.5, 14),
		Position = Vector3.new(0, 3, 0),
		Color = Color3.fromRGB(80, 84, 104),
		Material = Enum.Material.Metal,
		Parent = plaza,
	})
	conveyor:SetAttribute("IsConveyor", true)

	local spawnHolder = Instance.new("Folder")
	spawnHolder.Name = "ActiveGoobers"
	spawnHolder.Parent = plaza

	plaza.PrimaryPart = conveyor
	plaza.Parent = parent

	-- Paths out to each base, so the walk home is a readable gauntlet.
	for index = 1, Config.Base.Count do
		local origin = Config.GetBaseOrigin(index)
		local direction = origin.Unit
		local distance = origin.Magnitude
		makePart({
			Name = "Path" .. index,
			Size = Vector3.new(14, 1, distance),
			CFrame = CFrame.lookAt(direction * (distance / 2), direction * distance) * CFrame.Angles(0, 0, 0),
			Color = Color3.fromRGB(64, 68, 84),
			Material = Enum.Material.Cobblestone,
			Parent = plaza,
		})
	end
end

function WorldBuilder.Build(): Folder
	local existing = Workspace:FindFirstChild("World")
	if existing then
		existing:Destroy()
	end

	local world = Instance.new("Folder")
	world.Name = "World"

	buildPlaza(world)

	local bases = Instance.new("Folder")
	bases.Name = "Bases"
	bases.Parent = world
	for index = 1, Config.Base.Count do
		buildBase(index, bases)
	end

	world.Parent = Workspace

	for _, child in ipairs(Workspace:GetChildren()) do
		if child:IsA("SpawnLocation") then
			child:Destroy()
		end
	end
	local spawnPart = Instance.new("SpawnLocation")
	spawnPart.Name = "Spawn"
	spawnPart.Size = Vector3.new(20, 1, 20)
	spawnPart.Position = Vector3.new(0, 4, 45)
	spawnPart.Anchored = true
	spawnPart.CanCollide = false
	spawnPart.Color = Color3.fromRGB(255, 255, 255)
	spawnPart.Material = Enum.Material.Neon
	spawnPart.Duration = 0
	spawnPart.Parent = Workspace

	Lighting.Ambient = Color3.fromRGB(64, 66, 78)
	Lighting.OutdoorAmbient = Color3.fromRGB(100, 104, 124)
	Lighting.Brightness = 2
	Lighting.ClockTime = 14.5
	Lighting.FogEnd = 900

	return world
end

function WorldBuilder.GetBaseModel(index: number): Model?
	local world = Workspace:FindFirstChild("World")
	local bases = world and world:FindFirstChild("Bases")
	return bases and bases:FindFirstChild("Base" .. index) :: Model?
end

function WorldBuilder.GetPlaza(): Model?
	local world = Workspace:FindFirstChild("World")
	return world and world:FindFirstChild("Plaza") :: Model?
end

return WorldBuilder
