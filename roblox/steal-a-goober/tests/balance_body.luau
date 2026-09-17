local failures = 0
local checks = 0
local function check(label, condition, detail)
	checks += 1
	if not condition then
		failures += 1
		print(string.format("  FAIL  %s%s", label, detail and ("  -- " .. detail) or ""))
	end
end

print("== Format ==")
local cases = {
	{0, "0"}, {7, "7"}, {999, "999"}, {1000, "1K"}, {1234, "1.23K"},
	{12345, "12.3K"}, {123456, "123K"}, {1500000, "1.5M"}, {6.9e9, "6.9B"},
	{1.8e12, "1.8T"},
	-- Regression: trailing-zero trimming must not eat integer zeros.
	{300000, "300K"}, {110000000, "110M"}, {600000000, "600M"},
	{20, "20"}, {1200, "1.2K"}, {10000, "10K"}, {100000, "100K"},
}
for _, case in ipairs(cases) do
	local got = Format.Short(case[1])
	check("Short(" .. case[1] .. ")", got == case[2], "expected " .. case[2] .. " got " .. got)
end
print(string.format("  %d format checks", #cases))

print("")
print("== Rarity odds ==")
local function odds(luck)
	local weights, total = {}, 0
	for index, rarity in ipairs(Config.Rarities) do
		local w = rarity.Weight * luck ^ ((index - 1) / 3)
		weights[index] = w
		total += w
	end
	return weights, total
end

for _, luck in ipairs({1, 2.68, 4.36}) do
	local weights, total = odds(luck)
	local parts = {}
	for index, rarity in ipairs(Config.Rarities) do
		local pct = weights[index] / total * 100
		table.insert(parts, string.format("%s %.3f%%", rarity.Name:sub(1, 4), pct))
	end
	print(string.format("  luck %.2fx : %s", luck, table.concat(parts, "  ")))
end

local w1, t1 = odds(1)
local w2, t2 = odds(4.36)
local divineBase = w1[8] / t1
local divineMax = w2[8] / t2
check("divine is rare at base luck", divineBase < 0.0005, string.format("%.5f%%", divineBase * 100))
check("luck meaningfully improves divine", divineMax / divineBase > 10, string.format("%.1fx", divineMax / divineBase))
check("common still dominates at max luck", w2[1] / t2 > 0.25, string.format("%.1f%%", w2[1] / t2 * 100))

print("")
print("== Income ladder ==")
local byRarity = {}
for _, g in ipairs(Config.Goobers) do
	byRarity[g.Rarity] = byRarity[g.Rarity] or {}
	table.insert(byRarity[g.Rarity], g)
end
local prevTop = 0
for _, rarity in ipairs(Config.Rarities) do
	local pool = byRarity[rarity.Id] or {}
	check("rarity " .. rarity.Id .. " has goobers", #pool > 0)
	local lo, hi = math.huge, 0
	for _, g in ipairs(pool) do
		lo = math.min(lo, g.Income)
		hi = math.max(hi, g.Income)
	end
	local jump = prevTop > 0 and (lo / prevTop) or 0
	print(string.format("  %-10s %8s/s -> %8s/s   (x%.1f over previous tier)",
		rarity.Name, Format.Short(lo), Format.Short(hi), jump))
	if prevTop > 0 then
		check(rarity.Id .. " tier jump is a real step up", jump > 1.5, string.format("%.2fx", jump))
		check(rarity.Id .. " tier jump is not absurd", jump < 40, string.format("%.2fx", jump))
	end
	prevTop = hi
end

print("")
print("== Time to progress (fresh player, honest path, no stealing) ==")

-- Rolls a goober from the real weighted distribution at the given luck.
local function rollAt(luck)
	local weights, total = odds(luck)
	local roll = math.random() * total
	for index, rarity in ipairs(Config.Rarities) do
		roll -= weights[index]
		if roll <= 0 then
			local pool = byRarity[rarity.Id]
			return pool[math.random(1, #pool)]
		end
	end
	return byRarity.common[1]
end

-- One player, no stealing and no being stolen from: the pure solo floor.
-- Anything the social layer adds sits on top of this.
local function simulate(maxSeconds)
	local cash = Config.Economy.StartingCash
	local slots = Config.Base.StartingSlots
	local placed = { Config.GetGoober(Config.Economy.StarterGooberId) }
	local upgrades = {}
	for _, u in ipairs(Config.Upgrades) do upgrades[u.Id] = 1 end
	local milestones = {}

	local function income()
		local raw = 0
		for _, g in ipairs(placed) do raw += g.Income end
		return raw * Config.GetUpgradeValue(Config.GetUpgrade("income"), upgrades.income)
	end

	local function weakestIndex()
		local at, low = nil, math.huge
		for index, g in ipairs(placed) do
			if g.Income < low then at, low = index, g.Income end
		end
		return at, low
	end

	for second = 1, maxSeconds do
		cash += income()

		if second % Config.Spawner.IntervalSeconds == 0 then
			local offer = rollAt(Config.GetUpgradeValue(Config.GetUpgrade("luck"), upgrades.luck))
			local price = Config.GetGooberPrice(offer)
			if cash >= price then
				if #placed < slots then
					cash -= price
					table.insert(placed, offer)
				else
					local at, low = weakestIndex()
					if at and offer.Income > low then
						cash -= price
						placed[at] = offer
					end
				end
			end
		end

		if #placed >= slots then
			local slotCost = Config.GetSlotCost(slots)
			if slotCost and cash >= slotCost * 2 then
				cash -= slotCost
				slots += 1
			end
		end

		for _, u in ipairs({"income", "luck", "speed"}) do
			local up = Config.GetUpgrade(u)
			local cost = Config.GetUpgradeCost(up, upgrades[u])
			if cost and cash >= cost * 3 then
				cash -= cost
				upgrades[u] += 1
			end
		end

		local now = income()
		if not milestones.firstBuy and #placed >= 2 then milestones.firstBuy = second end
		if not milestones.fullStarter and #placed >= Config.Base.StartingSlots then milestones.fullStarter = second end
		if not milestones.firstSlot and slots > Config.Base.StartingSlots then milestones.firstSlot = second end
		if not milestones.k1 and now >= 1000 then milestones.k1 = second end
		if not milestones.k100 and now >= 100000 then milestones.k100 = second end
		if not milestones.m10 and now >= 10000000 then milestones.m10 = second end
		if not milestones.rebirth and cash >= Config.GetRebirthCost(0) then milestones.rebirth = second end
	end

	milestones.finalIncome = income()
	milestones.finalSlots = slots
	return milestones
end

local TRIALS = 40
local HORIZON = 60 * 120
math.randomseed(20260917)

local collected = {}
for _ = 1, TRIALS do
	local m = simulate(HORIZON)
	for key, value in pairs(m) do
		collected[key] = collected[key] or {}
		table.insert(collected[key], value)
	end
end

local function median(key)
	local list = collected[key]
	if not list or #list == 0 then return nil end
	table.sort(list)
	-- Only count it as reached if most trials got there.
	if #list < TRIALS * 0.5 then return nil end
	return list[#list // 2 + 1]
end

local function fmtTime(s)
	if not s then return string.format("not reached in %dm", HORIZON // 60) end
	return string.format("%dm %02ds", s // 60, s % 60)
end

print(string.format("  (median of %d simulated players over %dm)", TRIALS, HORIZON // 60))
print("  second goober bought : " .. fmtTime(median("firstBuy")))
print("  starter slots full   : " .. fmtTime(median("fullStarter")))
print("  first extra slot     : " .. fmtTime(median("firstSlot")))
print("  $1K/s income         : " .. fmtTime(median("k1")))
print("  $100K/s income       : " .. fmtTime(median("k100")))
print("  $10M/s income        : " .. fmtTime(median("m10")))
print("  first rebirth afford : " .. fmtTime(median("rebirth")))
print(string.format("  median income at %dm : %s/s across %d slots",
	HORIZON // 60, Format.Short(median("finalIncome") or 0), median("finalSlots") or 0))

-- The first minute decides whether a player stays at all.
check("buys something within 60s", (median("firstBuy") or 1e9) <= 60, fmtTime(median("firstBuy")))
-- A visible jump early is what converts a sampler into a session.
check("starter slots full within 5m", (median("fullStarter") or 1e9) <= 300, fmtTime(median("fullStarter")))
check("expands the base within 20m", (median("firstSlot") or 1e9) <= 1200, fmtTime(median("firstSlot")))
-- Day-1 players should feel the economy compounding, not flatline.
check("reaches $1K/s within 30m", (median("k1") or 1e9) <= 1800, fmtTime(median("k1")))
check("reaches $100K/s within 2h", median("k100") ~= nil, fmtTime(median("k100")))
-- ...but the top must stay out of reach, or there is no day 8-28.
check("does not trivially reach $10M/s", median("m10") == nil or median("m10") > 3600, fmtTime(median("m10")))
check("rebirth not reachable in first 30m", (median("rebirth") or 1e9) > 1800, fmtTime(median("rebirth")))

print("")
print("== Cost curves stay finite ==")
for _, u in ipairs(Config.Upgrades) do
	local top = Config.GetUpgradeCost(u, u.MaxLevel - 1)
	check(u.Id .. " max cost is finite", top < math.huge and top == top, tostring(top))
	print(string.format("  %-9s Lv%d -> Lv%d costs %s", u.Name, u.MaxLevel - 1, u.MaxLevel, Format.Short(top)))
end
local topSlot = Config.GetSlotCost(Config.Base.MaxSlots - 1)
print(string.format("  %-9s last slot costs %s", "Slots", Format.Short(topSlot)))
check("max slot cost is finite", topSlot < math.huge)
check("max slot returns nil", Config.GetSlotCost(Config.Base.MaxSlots) == nil)

print("")
print("== Vault / rebirth ==")
for r = 0, 5 do
	print(string.format("  rebirth %d: x%.2f income, %d vault slots, next costs %s",
		r, Config.GetRebirthMultiplier(r), Config.GetVaultSlots(r), Format.Short(Config.GetRebirthCost(r))))
end
check("vault caps out", Config.GetVaultSlots(99) == Config.Base.MaxVaultSlots)
check("rebirth multiplier grows", Config.GetRebirthMultiplier(3) > Config.GetRebirthMultiplier(2))

print("")
print("== Payback period (is buying ever worth it?) ==")
local lastPayback = 0
for _, rarity in ipairs(Config.Rarities) do
	local g = byRarity[rarity.Id][1]
	local payback = Config.GetGooberPrice(g) / g.Income
	print(string.format("  %-10s %-24s costs %8s, pays back in %s",
		rarity.Name, g.Name, Format.Short(Config.GetGooberPrice(g)), Format.Time(payback)))
	check(rarity.Id .. " payback beats the previous tier", payback > lastPayback,
		string.format("%.0fs vs %.0fs", payback, lastPayback))
	lastPayback = payback
end
check("entry tier pays back fast", Config.GetGooberPrice(byRarity.common[1]) / byRarity.common[1].Income < 60)
check("top tier pays back slowly", Config.GetGooberPrice(byRarity.divine[1]) / byRarity.divine[1].Income > 600)

print("")
if failures == 0 then
	print(string.format("PASS -- %d checks", checks))
else
	print(string.format("FAIL -- %d of %d checks failed", failures, checks))
end
