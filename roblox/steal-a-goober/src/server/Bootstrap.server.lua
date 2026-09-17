--[[
	Server entry point.

	Order matters: remotes and the world must exist before anything that reads
	them, and data must be loading before bases try to assign themselves.
]]

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
require(Shared.Remotes) -- creates the Remotes folder for clients to wait on

local Services = script.Parent.Services

local WorldBuilder = require(Services.WorldBuilder)
local DataService = require(Services.DataService)
local BaseService = require(Services.BaseService)
local GooberService = require(Services.GooberService)
local StealService = require(Services.StealService)
local ProgressionService = require(Services.ProgressionService)
local LeaderstatsService = require(Services.LeaderstatsService)

WorldBuilder.Build()

DataService.Start()
BaseService.Start()
ProgressionService.Start()
LeaderstatsService.Start()
GooberService.Start()
StealService.Start()

print(string.format("[%s] server ready", require(Shared.Config).GameName))
