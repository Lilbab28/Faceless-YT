--[[
	Through-wall markers for carriers and hot bases.

	A steal that nobody notices produces no chase, and a chase is the thing
	players record and post. So the moment someone picks up a goober, everyone
	is told where they are and what they have -- the more valuable the haul, the
	louder the marker. Hot bases get the same treatment in reverse: the richest
	player is always findable.
]]

local Players = game:GetService("Players")

local Markers = {}

local player = Players.LocalPlayer

-- userId -> BillboardGui
local carrierMarkers = {}
-- baseIndex -> BillboardGui
local heatMarkers = {}

local function makeMarker(adornee: Instance, text: string, color: Color3, offsetY: number): BillboardGui
	local gui = Instance.new("BillboardGui")
	gui.Adornee = adornee :: any
	gui.Size = UDim2.fromScale(16, 4)
	gui.StudsOffsetWorldSpace = Vector3.new(0, offsetY, 0)
	gui.AlwaysOnTop = true -- the whole point: visible through geometry
	gui.MaxDistance = 1000
	gui.Parent = player:WaitForChild("PlayerGui")

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.Text = text
	label.TextColor3 = color
	label.TextScaled = true
	label.TextStrokeTransparency = 0.2
	label.TextStrokeColor3 = Color3.new(0, 0, 0)
	label.Parent = gui

	return gui
end

function Markers.SetCarrier(userId: number, carrierName: string?, gooberName: string?, color: Color3?, rarityIndex: number?)
	local existing = carrierMarkers[userId]
	if existing then
		existing:Destroy()
		carrierMarkers[userId] = nil
	end

	if not gooberName then
		return
	end

	local carrier = Players:GetPlayerByUserId(userId)
	local character = carrier and carrier.Character
	local head = character and character:FindFirstChild("Head")
	if not head then
		return
	end

	-- Only the good stuff gets a global marker. Marking every Common would
	-- turn the screen into noise and make the real prizes harder to spot.
	if (rarityIndex or 1) < 3 and carrier ~= player then
		return
	end

	local marker = makeMarker(
		head,
		string.format("%s\ncarrying %s", carrierName or "?", gooberName),
		color or Color3.new(1, 1, 1),
		3.5
	)
	carrierMarkers[userId] = marker
end

function Markers.ClearCarrier(userId: number)
	local marker = carrierMarkers[userId]
	if marker then
		marker:Destroy()
		carrierMarkers[userId] = nil
	end
end

-- Heat markers are rebuilt from base attributes, which the server keeps
-- current, so no extra replication is needed for them.
local function refreshHeat()
	local world = workspace:FindFirstChild("World")
	local bases = world and world:FindFirstChild("Bases")
	if not bases then
		return
	end

	for _, base in ipairs(bases:GetChildren()) do
		local index = base:GetAttribute("BaseIndex")
		local heat = base:GetAttribute("Heat") or 0
		local ownerUserId = base:GetAttribute("OwnerUserId") or 0
		local marker = heatMarkers[index]

		if heat <= 0 or ownerUserId == 0 or ownerUserId == player.UserId then
			if marker then
				marker:Destroy()
				heatMarkers[index] = nil
			end
		else
			local owner = Players:GetPlayerByUserId(ownerUserId)
			local primary = (base :: Model).PrimaryPart
			if owner and primary then
				if not marker then
					marker = makeMarker(primary, "", Color3.fromRGB(255, 120, 80), 22)
					heatMarkers[index] = marker
				end
				local label = marker:FindFirstChild("Label") :: TextLabel
				label.Text = string.format("%s  %s HOT", owner.DisplayName, string.rep("!", math.ceil(heat * 3)))
				label.TextColor3 = Color3.fromRGB(255, 90 + 100 * (1 - heat), 70)
				marker.Enabled = base:GetAttribute("Locked") ~= true
			end
		end
	end
end

function Markers.Start()
	Players.PlayerRemoving:Connect(function(leaving)
		Markers.ClearCarrier(leaving.UserId)
	end)

	task.spawn(function()
		while true do
			task.wait(1)
			refreshHeat()
		end
	end)
end

return Markers
