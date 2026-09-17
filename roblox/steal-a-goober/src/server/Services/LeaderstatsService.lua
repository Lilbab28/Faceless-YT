--[[
	leaderstats drive the in-experience player list. They matter more than they
	look: a visible number that ticks up is what makes other players' progress
	legible, and comparison is a large part of why this genre retains.
]]

local Players = game:GetService("Players")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Format = require(Shared.Format)

local DataService = require(script.Parent.DataService)

local LeaderstatsService = {}

local function build(player: Player)
	local deadline = os.clock() + 20
	while not DataService.IsLoaded(player) and os.clock() < deadline do
		task.wait(0.1)
	end

	local data = DataService.Get(player)
	if not data or not player.Parent then
		return
	end

	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"

	-- StringValue so we can show "1.2M" instead of an unreadable integer.
	local cash = Instance.new("StringValue")
	cash.Name = Config.Currency.Name
	cash.Value = Format.Short(data.Cash)
	cash.Parent = stats

	local rebirths = Instance.new("IntValue")
	rebirths.Name = "Rebirths"
	rebirths.Value = data.Rebirths
	rebirths.Parent = stats

	stats.Parent = player

	task.spawn(function()
		while player.Parent do
			local current = DataService.Get(player)
			if current then
				cash.Value = Format.Short(current.Cash)
				rebirths.Value = current.Rebirths
			end
			task.wait(0.5)
		end
	end)
end

function LeaderstatsService.Start()
	Players.PlayerAdded:Connect(function(player)
		task.spawn(build, player)
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(build, player)
	end
end

return LeaderstatsService
