--[[
	STEAL A GOOBER -- all tuning lives here.

	Design notes, so future-you knows which numbers are load-bearing:

	* The income spread across rarities is the retention curve. Top games in
	  this genre run ~10-15x per tier across 8 tiers, ending 9 orders of
	  magnitude above the starter. That gap is not a bug; it is the reason a
	  player is still chasing something on day 20.

	* Carry vulnerability is the game. A goober in transit is slow, loud and
	  stealable. Every value in Config.Carry trades player safety for drama --
	  drama is what gets clipped, and clips are the marketing budget.

	* Heat, Vault and Grace are the anti-churn systems. This genre's usual
	  failure is that a robbed player quits, so leaders farm ghosts. Do not
	  tune these to zero without replacing them.
]]

local Config = {}

Config.GameName = "Steal a Goober"

Config.Currency = {
	Name = "Cash",
	Symbol = "$",
}

--[[ Rarity ]]

-- Order matters: index is used for sorting, colour and "is this better than
-- what I have" comparisons.
Config.Rarities = {
	{ Id = "common", Name = "Common", Color = Color3.fromRGB(180, 180, 190), Weight = 1000 },
	{ Id = "uncommon", Name = "Uncommon", Color = Color3.fromRGB(110, 220, 120), Weight = 420 },
	{ Id = "rare", Name = "Rare", Color = Color3.fromRGB(90, 160, 255), Weight = 150 },
	{ Id = "epic", Name = "Epic", Color = Color3.fromRGB(180, 110, 255), Weight = 48 },
	{ Id = "legendary", Name = "Legendary", Color = Color3.fromRGB(255, 190, 60), Weight = 14 },
	{ Id = "mythic", Name = "Mythic", Color = Color3.fromRGB(255, 90, 110), Weight = 4 },
	{ Id = "cosmic", Name = "Cosmic", Color = Color3.fromRGB(90, 240, 255), Weight = 1 },
	{ Id = "divine", Name = "Divine", Color = Color3.fromRGB(255, 255, 210), Weight = 0.12 },
}

--[[
	The roster. Income is per second while placed on a pedestal.

	Names are deliberately original. The genre aesthetic is absurd
	pseudo-Italian nonsense, which is free to use -- specific character names
	from existing games are not, and that distinction has been litigated.
]]
Config.Goobers = {
	-- Common: ~$2/s
	{ Id = "glorbo", Name = "Glorbo Fruttini", Rarity = "common", Income = 2, Color = Color3.fromRGB(226, 148, 92) },
	{ Id = "wibble", Name = "Wibble Wobbelini", Rarity = "common", Income = 3, Color = Color3.fromRGB(198, 196, 120) },
	{ Id = "snorf", Name = "Snorf Macaroni", Rarity = "common", Income = 4, Color = Color3.fromRGB(240, 206, 122) },
	{ Id = "plonk", Name = "Plonk Zucchini", Rarity = "common", Income = 5, Color = Color3.fromRGB(122, 178, 96) },

	-- Uncommon: ~15x
	{ Id = "bazooki", Name = "Bazooki Ravioli", Rarity = "uncommon", Income = 28, Color = Color3.fromRGB(232, 172, 110) },
	{ Id = "flumph", Name = "Flumph Tortelli", Rarity = "uncommon", Income = 40, Color = Color3.fromRGB(150, 210, 140) },
	{ Id = "grunk", Name = "Grunk Mozzarella", Rarity = "uncommon", Income = 55, Color = Color3.fromRGB(245, 240, 220) },
	{ Id = "zibble", Name = "Zibble Pistacchio", Rarity = "uncommon", Income = 72, Color = Color3.fromRGB(140, 200, 110) },

	-- Rare
	{ Id = "krongle", Name = "Krongle Spaghetti", Rarity = "rare", Income = 420, Color = Color3.fromRGB(240, 214, 140) },
	{ Id = "blorbo", Name = "Blorbo Provolone", Rarity = "rare", Income = 600, Color = Color3.fromRGB(250, 228, 160) },
	{ Id = "thwomp", Name = "Thwomp Cannelloni", Rarity = "rare", Income = 850, Color = Color3.fromRGB(210, 150, 110) },
	{ Id = "vroomba", Name = "Vroomba Gorgonzola", Rarity = "rare", Income = 1100, Color = Color3.fromRGB(180, 200, 210) },

	-- Epic
	{ Id = "zappatron", Name = "Zappatron Linguini", Rarity = "epic", Income = 6500, Color = Color3.fromRGB(190, 130, 255) },
	{ Id = "grumbus", Name = "Grumbus Capricciosa", Rarity = "epic", Income = 9200, Color = Color3.fromRGB(220, 120, 200) },
	{ Id = "nyoom", Name = "Nyoom Fettucine", Rarity = "epic", Income = 13000, Color = Color3.fromRGB(160, 140, 255) },
	{ Id = "kablammo", Name = "Kablammo Pecorino", Rarity = "epic", Income = 18000, Color = Color3.fromRGB(230, 160, 255) },

	-- Legendary
	{ Id = "chronk", Name = "Chronk Vesuvio", Rarity = "legendary", Income = 95000, Color = Color3.fromRGB(255, 150, 60) },
	{ Id = "splorch", Name = "Splorch Amatriciana", Rarity = "legendary", Income = 140000, Color = Color3.fromRGB(255, 120, 80) },
	{ Id = "wamboozle", Name = "Wamboozle Carbonara", Rarity = "legendary", Income = 210000, Color = Color3.fromRGB(255, 205, 110) },
	{ Id = "zizzle", Name = "Zizzle Puttanesca", Rarity = "legendary", Income = 300000, Color = Color3.fromRGB(255, 175, 50) },

	-- Mythic
	{ Id = "obliterator", Name = "Obliterator Bolognese", Rarity = "mythic", Income = 1600000, Color = Color3.fromRGB(255, 70, 90) },
	{ Id = "quantum", Name = "Quantum Focaccia", Rarity = "mythic", Income = 2400000, Color = Color3.fromRGB(255, 110, 140) },
	{ Id = "thunderclap", Name = "Thunderclap Stracciatella", Rarity = "mythic", Income = 3600000, Color = Color3.fromRGB(255, 140, 160) },
	{ Id = "vortex", Name = "Vortex Panzanella", Rarity = "mythic", Income = 5200000, Color = Color3.fromRGB(230, 60, 120) },

	-- Cosmic
	{ Id = "galactus", Name = "Galacto Gnocchi", Rarity = "cosmic", Income = 28000000, Color = Color3.fromRGB(90, 240, 255) },
	{ Id = "nebula", Name = "Nebula Sfogliatella", Rarity = "cosmic", Income = 45000000, Color = Color3.fromRGB(120, 200, 255) },
	{ Id = "eventide", Name = "Eventide Arancini", Rarity = "cosmic", Income = 72000000, Color = Color3.fromRGB(150, 255, 240) },
	{ Id = "supernova", Name = "Supernova Cacciatore", Rarity = "cosmic", Income = 110000000, Color = Color3.fromRGB(80, 255, 210) },

	-- Divine: the "post it in the group chat" tier.
	{ Id = "omega", Name = "Omega Tiramisu", Rarity = "divine", Income = 600000000, Color = Color3.fromRGB(255, 255, 220) },
	{ Id = "infinity", Name = "Infinity Panettone", Rarity = "divine", Income = 1200000000, Color = Color3.fromRGB(255, 250, 190) },
	{ Id = "celestial", Name = "Celestial Bombolone", Rarity = "divine", Income = 2600000000, Color = Color3.fromRGB(255, 245, 160) },
	{ Id = "apex", Name = "Apex Zabaglione", Rarity = "divine", Income = 6900000000, Color = Color3.fromRGB(255, 255, 255) },
}

--[[
	Cold start.

	A new player has no income and no cash, and goobers are the only source of
	both -- so without a seed they can never make the first purchase. Every
	game in this genre hands you a free starter for exactly this reason. The
	cash on top means the very first conveyor roll is affordable, so a player
	buys something within seconds of spawning rather than standing still
	waiting for a trickle.
]]
Config.Economy = {
	StartingCash = 250,
	StarterGooberId = "glorbo",
}

--[[ Bases ]]

Config.Base = {
	Count = 8, -- bases in the map = max players per server
	Size = Vector3.new(64, 1, 64),
	RingRadius = 190, -- bases sit in a circle around the plaza
	StartingSlots = 4,
	MaxSlots = 16,
	SlotCostBase = 5000,
	SlotCostGrowth = 4.1,
	-- Vault slots cannot be stolen from. This is the anti-churn floor.
	StartingVaultSlots = 1,
	VaultSlotsPerRebirth = 1,
	MaxVaultSlots = 6,
	-- Locking the base blocks thieves, but income halves while locked, so
	-- turtling forever is not a strategy.
	LockDurationSeconds = 45,
	LockCooldownSeconds = 120,
	LockedIncomeMultiplier = 0.5,
}

--[[ Carrying and stealing ]]

Config.Carry = {
	-- Carrying is slow and loud on purpose: this is where the drama happens.
	WalkSpeed = 11,
	NormalWalkSpeed = 20,
	-- Seconds a thief is stunned when hit, dropping what they carry.
	StunSeconds = 3.5,
	-- How close you must be to hit a carrier.
	HitRange = 14,
	HitCooldownSeconds = 1.2,
	-- A dropped goober returns to its owner's base after this long.
	DroppedReturnSeconds = 12,
	-- Grace period for brand new players, in seconds. Protects the day-1
	-- retention number, which the 2026 discovery algorithm weights heavily.
	NewPlayerGraceSeconds = 600,
	-- You cannot be robbed again immediately after being robbed.
	RobbedImmunitySeconds = 25,
}

--[[ Spawning ]]

Config.Spawner = {
	-- A goober appears on the plaza conveyor this often.
	IntervalSeconds = 6,
	-- Maximum unclaimed goobers on the plaza at once.
	MaxActive = 12,
	-- Unclaimed goobers despawn so the plaza never clogs.
	DespawnSeconds = 45,
	--[[
		Buying off the conveyor costs this multiple of the goober's income,
		scaled up by rarity tier.

		A flat multiple is the trap: it makes a Divine proportionally as cheap
		as a Common while paying nine orders of magnitude more, so once the
		compounding starts nothing slows it and the whole game is finished in
		an afternoon. Scaling the multiple by tier turns payback from ~45s at
		the bottom to ~15min at the top, which is what keeps a chase alive into
		week two instead of ending on day one.
	]]
	PriceIncomeMultiple = 45,
	PriceRarityGrowth = 1.62,
}

--[[ Upgrades ]]

Config.Upgrades = {
	{
		Id = "luck",
		Name = "Luck",
		Description = "Better goobers appear on the conveyor.",
		MaxLevel = 25,
		BaseCost = 2500,
		CostGrowth = 1.62,
		BaseValue = 1,
		ValuePerLevel = 0.14, -- rarity weight bias multiplier
		ValueSuffix = "x rare odds",
	},
	{
		Id = "speed",
		Name = "Speed",
		Description = "Move faster, including while carrying.",
		MaxLevel = 20,
		BaseCost = 1800,
		CostGrowth = 1.58,
		BaseValue = 20,
		ValuePerLevel = 1.4,
		ValueSuffix = " walkspeed",
	},
	{
		Id = "grip",
		Name = "Grip",
		Description = "Take more hits before dropping what you carry.",
		MaxLevel = 10,
		BaseCost = 9000,
		CostGrowth = 2.1,
		BaseValue = 1,
		ValuePerLevel = 1, -- hits required to make you drop
		ValueSuffix = " hits to drop",
	},
	{
		Id = "income",
		Name = "Payout",
		Description = "All your goobers earn more.",
		MaxLevel = 30,
		BaseCost = 6000,
		CostGrowth = 1.74,
		BaseValue = 1,
		ValuePerLevel = 0.12,
		ValueSuffix = "x income",
	},
}

Config.Rebirth = {
	BaseCost = 25000000,
	CostGrowth = 9,
	MultiplierPerRebirth = 0.5,
}

--[[ Heat: high earners glow and broadcast their position. ]]

Config.Heat = {
	-- Income/sec at which a base is fully "hot".
	FullHeatIncome = 5000000,
	-- Below this, a base is not highlighted at all.
	MinHeatIncome = 50000,
}

Config.Tick = {
	-- Income is paid on this interval, not per frame.
	IncomeSeconds = 1,
	-- Carry/steal proximity sweep.
	InteractionHz = 12,
}

Config.Data = {
	StoreName = "GooberData_v1",
	AutosaveSeconds = 90,
	LockTimeoutSeconds = 900,
	MaxRetries = 5,
}

--[[ Lookups ]]

local goobersById = {}
for _, goober in ipairs(Config.Goobers) do
	goobersById[goober.Id] = goober
end

local raritiesById = {}
local rarityIndexById = {}
for index, rarity in ipairs(Config.Rarities) do
	raritiesById[rarity.Id] = rarity
	rarityIndexById[rarity.Id] = index
end

local goobersByRarity = {}
for _, goober in ipairs(Config.Goobers) do
	local bucket = goobersByRarity[goober.Rarity]
	if not bucket then
		bucket = {}
		goobersByRarity[goober.Rarity] = bucket
	end
	table.insert(bucket, goober)
end

function Config.GetGoober(id: string)
	return goobersById[id]
end

function Config.GetRarity(id: string)
	return raritiesById[id]
end

function Config.GetRarityIndex(id: string): number
	return rarityIndexById[id] or 1
end

function Config.GetGoobersOfRarity(rarityId: string)
	return goobersByRarity[rarityId] or {}
end

function Config.GetUpgrade(id: string)
	for _, upgrade in ipairs(Config.Upgrades) do
		if upgrade.Id == id then
			return upgrade
		end
	end
	return nil
end

function Config.GetUpgradeCost(upgrade, level: number): number?
	if level >= upgrade.MaxLevel then
		return nil
	end
	return math.floor(upgrade.BaseCost * upgrade.CostGrowth ^ (level - 1))
end

function Config.GetUpgradeValue(upgrade, level: number): number
	return upgrade.BaseValue + upgrade.ValuePerLevel * (level - 1)
end

function Config.GetSlotCost(currentSlots: number): number?
	if currentSlots >= Config.Base.MaxSlots then
		return nil
	end
	local bought = currentSlots - Config.Base.StartingSlots
	return math.floor(Config.Base.SlotCostBase * Config.Base.SlotCostGrowth ^ bought)
end

function Config.GetRebirthCost(rebirths: number): number
	return math.floor(Config.Rebirth.BaseCost * Config.Rebirth.CostGrowth ^ rebirths)
end

function Config.GetRebirthMultiplier(rebirths: number): number
	return 1 + Config.Rebirth.MultiplierPerRebirth * rebirths
end

function Config.GetGooberPrice(goober): number
	local tier = Config.GetRarityIndex(goober.Rarity)
	local multiple = Config.Spawner.PriceIncomeMultiple * Config.Spawner.PriceRarityGrowth ^ (tier - 1)
	return math.floor(goober.Income * multiple)
end

function Config.GetVaultSlots(rebirths: number): number
	return math.min(
		Config.Base.MaxVaultSlots,
		Config.Base.StartingVaultSlots + rebirths * Config.Base.VaultSlotsPerRebirth
	)
end

function Config.GetBaseOrigin(index: number): Vector3
	local angle = (index - 1) / Config.Base.Count * math.pi * 2
	return Vector3.new(math.cos(angle) * Config.Base.RingRadius, 0, math.sin(angle) * Config.Base.RingRadius)
end

return Config
