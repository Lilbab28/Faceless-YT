--[[
	Number abbreviation. Simulators run into astronomically large numbers, and
	"1.24Qd" reads instantly where "1240000000000000" does not.
]]

local Format = {}

local SUFFIXES = {
	"", "K", "M", "B", "T", "Qd", "Qn", "Sx", "Sp", "Oc", "No", "Dc",
	"UDc", "DDc", "TDc", "QaDc", "QnDc", "SxDc", "SpDc", "OcDc", "NoDc", "Vg",
}

function Format.Short(value: number): string
	if value ~= value or value == math.huge then
		return "∞"
	end

	local sign = value < 0 and "-" or ""
	value = math.abs(value)

	if value < 1000 then
		-- Whole numbers below 1K read better without a decimal.
		return sign .. tostring(math.floor(value))
	end

	local tier = math.floor(math.log(value, 1000))
	tier = math.clamp(tier, 1, #SUFFIXES - 1)

	local scaled = value / (1000 ^ tier)

	-- Keep three significant figures: 1.24K, 12.4K, 124K.
	local text
	if scaled < 10 then
		text = string.format("%.2f", scaled)
	elseif scaled < 100 then
		text = string.format("%.1f", scaled)
	else
		text = string.format("%.0f", scaled)
	end

	-- Trim trailing zeros so we get "1.2K" rather than "1.20K" -- but only
	-- after a decimal point. Trimming unconditionally turns "300" into "3",
	-- which silently misreports every round number by orders of magnitude.
	if text:find("%.") then
		text = text:gsub("0+$", "")
		text = text:gsub("%.$", "")
	end

	return sign .. text .. SUFFIXES[tier + 1]
end

function Format.Commas(value: number): string
	local text = tostring(math.floor(math.abs(value)))
	local formatted = text:reverse():gsub("(%d%d%d)", "%1,"):reverse()
	formatted = formatted:gsub("^,", "")
	return (value < 0 and "-" or "") .. formatted
end

function Format.Time(seconds: number): string
	seconds = math.max(0, math.floor(seconds))
	if seconds < 60 then
		return seconds .. "s"
	elseif seconds < 3600 then
		return string.format("%dm %ds", seconds // 60, seconds % 60)
	end
	return string.format("%dh %dm", seconds // 3600, (seconds % 3600) // 60)
end

return Format
