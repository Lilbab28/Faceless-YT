--[[
	Creates remotes on the server, waits for them on the client. Both sides call
	Remotes.Get(name) and never touch ReplicatedStorage directly.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local IS_SERVER = RunService:IsServer()

-- name -> class
local DEFINITIONS = {
	-- Server -> client
	StateChanged = "RemoteEvent", -- batched player state push
	Notify = "RemoteEvent", -- toast message
	Alert = "RemoteEvent", -- "someone is robbing you" / high-priority event

	-- Client -> server
	-- Pickup, placing and stealing all run off ProximityPrompts handled on the
	-- server, so they need no remote: the server reads the target off the
	-- prompt's own parent and cannot be pointed at anything else.
	RequestUpgrade = "RemoteEvent",
	RequestRebirth = "RemoteEvent",
	RequestBuySlot = "RemoteEvent",
	RequestLock = "RemoteEvent",
	RequestHit = "RemoteEvent", -- swing at a nearby carrier
	RequestVault = "RemoteEvent", -- move a placed goober into the vault
}

local Remotes = {}

local folder: Folder
if IS_SERVER then
	folder = ReplicatedStorage:FindFirstChild("Remotes") :: Folder
	if not folder then
		folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = ReplicatedStorage
	end

	for name, className in pairs(DEFINITIONS) do
		if not folder:FindFirstChild(name) then
			local remote = Instance.new(className)
			remote.Name = name
			remote.Parent = folder
		end
	end
else
	folder = ReplicatedStorage:WaitForChild("Remotes", 30) :: Folder
	assert(folder, "Remotes folder never replicated")
end

function Remotes.Get(name: string)
	assert(DEFINITIONS[name], string.format("Unknown remote %q", name))
	local remote = folder:WaitForChild(name, 10)
	assert(remote, string.format("Remote %q never replicated", name))
	return remote
end

return Remotes
