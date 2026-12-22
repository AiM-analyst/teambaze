/** Curated country/region choices used by onboarding and club settings. */
export const COUNTRY_OPTIONS = [
  { value: "GB", label: "United Kingdom" },
  { value: "IE", label: "Ireland" },
  { value: "NG", label: "Nigeria" },
  { value: "GH", label: "Ghana" },
  { value: "ZA", label: "South Africa" },
  { value: "KE", label: "Kenya" },
  { value: "UG", label: "Uganda" },
  { value: "TZ", label: "Tanzania" },
  { value: "US", label: "United States" },
  { value: "CA", label: "Canada" },
  { value: "AU", label: "Australia" },
  { value: "NZ", label: "New Zealand" },
  { value: "IN", label: "India" },
  { value: "PK", label: "Pakistan" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "FR", label: "France" },
  { value: "DE", label: "Germany" },
  { value: "ES", label: "Spain" },
  { value: "NL", label: "Netherlands" },
  { value: "OTHER", label: "Other" },
] as const;

/** Common club locations. "Other / not listed" reveals a free-text fallback. */
export const CITY_OPTIONS = [
  { value: "London", label: "London" },
  { value: "Manchester", label: "Manchester" },
  { value: "Birmingham", label: "Birmingham" },
  { value: "Liverpool", label: "Liverpool" },
  { value: "Leeds", label: "Leeds" },
  { value: "Nottingham", label: "Nottingham" },
  { value: "Bristol", label: "Bristol" },
  { value: "Dublin", label: "Dublin" },
  { value: "Lagos", label: "Lagos" },
  { value: "Abuja", label: "Abuja" },
  { value: "Accra", label: "Accra" },
  { value: "Johannesburg", label: "Johannesburg" },
  { value: "Cape Town", label: "Cape Town" },
  { value: "Nairobi", label: "Nairobi" },
  { value: "Kampala", label: "Kampala" },
  { value: "Dar es Salaam", label: "Dar es Salaam" },
  { value: "New York", label: "New York" },
  { value: "Toronto", label: "Toronto" },
  { value: "Sydney", label: "Sydney" },
  { value: "Auckland", label: "Auckland" },
  { value: "Mumbai", label: "Mumbai" },
  { value: "Dubai", label: "Dubai" },
  { value: "Paris", label: "Paris" },
  { value: "Berlin", label: "Berlin" },
] as const;

export const TIMEZONE_OPTIONS = [
  { value: "Europe/London", label: "London (GMT/BST)" },
  { value: "Europe/Dublin", label: "Dublin (GMT/IST)" },
  { value: "Africa/Lagos", label: "Lagos (WAT)" },
  { value: "Africa/Accra", label: "Accra (GMT)" },
  { value: "Africa/Johannesburg", label: "Johannesburg (SAST)" },
  { value: "Africa/Nairobi", label: "Nairobi (EAT)" },
  { value: "Africa/Kampala", label: "Kampala (EAT)" },
  { value: "Africa/Dar_es_Salaam", label: "Dar es Salaam (EAT)" },
  { value: "America/New_York", label: "New York (ET)" },
  { value: "America/Chicago", label: "Chicago (CT)" },
  { value: "America/Los_Angeles", label: "Los Angeles (PT)" },
  { value: "America/Toronto", label: "Toronto (ET)" },
  { value: "Australia/Sydney", label: "Sydney (AET)" },
  { value: "Pacific/Auckland", label: "Auckland (NZT)" },
  { value: "Asia/Kolkata", label: "Mumbai / India (IST)" },
  { value: "Asia/Karachi", label: "Karachi / Pakistan (PKT)" },
  { value: "Asia/Dubai", label: "Dubai (GST)" },
  { value: "Europe/Paris", label: "Paris (CET/CEST)" },
  { value: "Europe/Berlin", label: "Berlin (CET/CEST)" },
  { value: "Europe/Madrid", label: "Madrid (CET/CEST)" },
  { value: "Europe/Amsterdam", label: "Amsterdam (CET/CEST)" },
  { value: "UTC", label: "UTC" },
] as const;

export const CURRENCY_OPTIONS = [
  { value: "GBP", label: "GBP — Pound sterling" },
  { value: "EUR", label: "EUR — Euro" },
  { value: "USD", label: "USD — US dollar" },
  { value: "NGN", label: "NGN — Nigerian naira" },
  { value: "GHS", label: "GHS — Ghanaian cedi" },
  { value: "ZAR", label: "ZAR — South African rand" },
  { value: "KES", label: "KES — Kenyan shilling" },
  { value: "UGX", label: "UGX — Ugandan shilling" },
  { value: "TZS", label: "TZS — Tanzanian shilling" },
  { value: "CAD", label: "CAD — Canadian dollar" },
  { value: "AUD", label: "AUD — Australian dollar" },
  { value: "NZD", label: "NZD — New Zealand dollar" },
  { value: "INR", label: "INR — Indian rupee" },
  { value: "PKR", label: "PKR — Pakistani rupee" },
  { value: "AED", label: "AED — UAE dirham" },
  { value: "CHF", label: "CHF — Swiss franc" },
] as const;

/** International calling prefixes used to keep club phone numbers aligned with country. */
export const COUNTRY_DIAL_CODES: Record<string, string> = {
  GB: "+44",
  IE: "+353",
  NG: "+234",
  GH: "+233",
  ZA: "+27",
  KE: "+254",
  UG: "+256",
  TZ: "+255",
  US: "+1",
  CA: "+1",
  AU: "+61",
  NZ: "+64",
  IN: "+91",
  PK: "+92",
  AE: "+971",
  FR: "+33",
  DE: "+49",
  ES: "+34",
  NL: "+31",
};

export type LocationOption = { value: string; label: string };

function choices(values: string[]): LocationOption[] {
  return values.map((value) => ({ value, label: value }));
}

/** Country-specific subdivisions used by onboarding and club profile editing. */
export const COUNTRY_REGIONS: Record<string, LocationOption[]> = {
  GB: choices(["England", "Scotland", "Wales", "Northern Ireland"]),
  IE: choices(["Dublin", "Cork", "Galway", "Limerick", "Kildare", "Waterford"]),
  NG: choices(["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara", "Federal Capital Territory"]),
  GH: choices(["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"]),
  ZA: choices(["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "Northern Cape", "North West", "Western Cape"]),
  KE: choices(["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Uasin Gishu", "Kiambu", "Machakos", "Kakamega", "Kilifi", "Meru"]),
  UG: choices(["Central", "Eastern", "Northern", "Western"]),
  TZ: choices(["Arusha", "Dar es Salaam", "Dodoma", "Geita", "Kilimanjaro", "Mwanza", "Mbeya", "Morogoro", "Tanga", "Zanzibar"]),
  US: choices(["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"]),
  CA: choices(["Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Nova Scotia", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Northwest Territories", "Nunavut", "Yukon"]),
  AU: choices(["Australian Capital Territory", "New South Wales", "Northern Territory", "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia"]),
  NZ: choices(["Auckland", "Bay of Plenty", "Canterbury", "Gisborne", "Hawke's Bay", "Manawatū-Whanganui", "Marlborough", "Nelson", "Northland", "Otago", "Southland", "Taranaki", "Tasman", "Waikato", "Wellington", "West Coast"]),
  IN: choices(["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi"]),
  PK: choices(["Balochistan", "Khyber Pakhtunkhwa", "Punjab", "Sindh", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Jammu and Kashmir"]),
  AE: choices(["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"]),
  FR: choices(["Auvergne-Rhône-Alpes", "Bourgogne-Franche-Comté", "Brittany", "Centre-Val de Loire", "Corsica", "Grand Est", "Hauts-de-France", "Île-de-France", "Normandy", "Nouvelle-Aquitaine", "Occitanie", "Pays de la Loire", "Provence-Alpes-Côte d'Azur"]),
  DE: choices(["Baden-Württemberg", "Bavaria", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hesse", "Lower Saxony", "Mecklenburg-Vorpommern", "North Rhine-Westphalia", "Rhineland-Palatinate", "Saarland", "Saxony", "Saxony-Anhalt", "Schleswig-Holstein", "Thuringia"]),
  ES: choices(["Andalusia", "Aragon", "Asturias", "Balearic Islands", "Basque Country", "Canary Islands", "Cantabria", "Castile and León", "Castile-La Mancha", "Catalonia", "Extremadura", "Galicia", "La Rioja", "Madrid", "Murcia", "Navarre", "Valencia"]),
  NL: choices(["Drenthe", "Flevoland", "Friesland", "Gelderland", "Groningen", "Limburg", "North Brabant", "North Holland", "Overijssel", "South Holland", "Utrecht", "Zeeland"]),
};

export const COUNTRY_CITIES: Record<string, LocationOption[]> = {
  GB: choices(["London", "Manchester", "Birmingham", "Liverpool", "Leeds", "Nottingham", "Bristol", "Sheffield", "Newcastle"]),
  IE: choices(["Dublin", "Cork", "Galway", "Limerick", "Waterford"]),
  NG: choices(["Lagos", "Abuja", "Ibadan", "Benin City", "Port Harcourt", "Kano", "Enugu", "Kaduna", "Jos"]),
  GH: choices(["Accra", "Kumasi", "Takoradi", "Tamale", "Cape Coast"]),
  ZA: choices(["Johannesburg", "Cape Town", "Durban", "Pretoria", "Gqeberha", "Bloemfontein"]),
  KE: choices(["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret"]),
  UG: choices(["Kampala", "Entebbe", "Jinja", "Mbarara", "Gulu"]),
  TZ: choices(["Dar es Salaam", "Arusha", "Dodoma", "Mwanza", "Mbeya", "Zanzibar City"]),
  US: choices(["New York", "Los Angeles", "Chicago", "Houston", "Phoenix", "Philadelphia", "San Antonio", "San Diego", "Dallas", "Boston", "Seattle", "Miami"]),
  CA: choices(["Toronto", "Vancouver", "Montreal", "Calgary", "Ottawa", "Edmonton", "Winnipeg", "Quebec City"]),
  AU: choices(["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Canberra", "Hobart", "Darwin"]),
  NZ: choices(["Auckland", "Wellington", "Christchurch", "Hamilton", "Tauranga", "Dunedin"]),
  IN: choices(["Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata", "Pune", "Ahmedabad", "Jaipur"]),
  PK: choices(["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Peshawar", "Quetta", "Multan"]),
  AE: choices(["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Al Ain", "Ras Al Khaimah"]),
  FR: choices(["Paris", "Marseille", "Lyon", "Toulouse", "Nice", "Nantes", "Bordeaux", "Lille"]),
  DE: choices(["Berlin", "Hamburg", "Munich", "Cologne", "Frankfurt", "Stuttgart", "Düsseldorf", "Leipzig"]),
  ES: choices(["Madrid", "Barcelona", "Valencia", "Seville", "Zaragoza", "Málaga", "Bilbao"]),
  NL: choices(["Amsterdam", "Rotterdam", "The Hague", "Utrecht", "Eindhoven", "Groningen"]),
};

export const COUNTRY_DEFAULTS: Record<string, { timezone: string; currency: string }> = {
  GB: { timezone: "Europe/London", currency: "GBP" }, IE: { timezone: "Europe/Dublin", currency: "EUR" },
  NG: { timezone: "Africa/Lagos", currency: "NGN" }, GH: { timezone: "Africa/Accra", currency: "GHS" },
  ZA: { timezone: "Africa/Johannesburg", currency: "ZAR" }, KE: { timezone: "Africa/Nairobi", currency: "KES" },
  UG: { timezone: "Africa/Kampala", currency: "UGX" }, TZ: { timezone: "Africa/Dar_es_Salaam", currency: "TZS" },
  US: { timezone: "America/New_York", currency: "USD" }, CA: { timezone: "America/Toronto", currency: "CAD" },
  AU: { timezone: "Australia/Sydney", currency: "AUD" }, NZ: { timezone: "Pacific/Auckland", currency: "NZD" },
  IN: { timezone: "Asia/Kolkata", currency: "INR" }, PK: { timezone: "Asia/Karachi", currency: "PKR" },
  AE: { timezone: "Asia/Dubai", currency: "AED" }, FR: { timezone: "Europe/Paris", currency: "EUR" },
  DE: { timezone: "Europe/Berlin", currency: "EUR" }, ES: { timezone: "Europe/Madrid", currency: "EUR" },
  NL: { timezone: "Europe/Amsterdam", currency: "EUR" },
};

export function regionsForCountry(country: string | null | undefined): LocationOption[] {
  return COUNTRY_REGIONS[country ?? ""] ?? [];
}

export function citiesForCountry(country: string | null | undefined): LocationOption[] {
  return COUNTRY_CITIES[country ?? ""] ?? [];
}

export function countryDefaults(country: string | null | undefined): { timezone: string; currency: string } | null {
  return COUNTRY_DEFAULTS[country ?? ""] ?? null;
}

export function dialCodeForCountry(country: string | null | undefined): string {
  return COUNTRY_DIAL_CODES[country ?? ""] ?? "";
}

/**
 * Keep a phone value in a predictable international format. This deliberately
 * does not attempt to prove that a number is assigned; it only applies the
 * selected country's calling code and removes a duplicated local trunk zero.
 */
export function normalisePhoneForCountry(value: string, country: string | null | undefined): string {
  const raw = value.trim();
  if (!raw) return "";
  const dial = dialCodeForCountry(country);
  if (!dial) return raw;

  let digits = raw.replace(/[^\d+]/g, "").replace(/^00/, "").replace(/^\+/, "");
  const knownCodes = Object.values(COUNTRY_DIAL_CODES)
    .map((code) => code.slice(1))
    .sort((a, b) => b.length - a.length);
  const existingCode = knownCodes.find((code) => digits.startsWith(code) && digits.length > code.length + 6);
  if (existingCode) digits = digits.slice(existingCode.length);
  digits = digits.replace(/^0+/, "");
  return digits ? `${dial} ${digits}` : dial;
}

export function phoneMatchesCountry(value: string, country: string | null | undefined): boolean {
  const dial = dialCodeForCountry(country);
  if (!dial) return true;
  return value.replace(/[^\d+]/g, "").startsWith(dial);
}

export function countryLabel(code: string | null | undefined): string {
  return COUNTRY_OPTIONS.find((country) => country.value === code)?.label ?? code ?? "";
}
