// All brand copy lives here. Brand name is a working value until the owner confirms it.
export const brand = { name: "BAALVION JETS", full: "Baalvion Jets", tag: "Private jet charter", legal: "Baalvion Industries Private Limited", phone: "+91 89512 84770", phoneRaw: "918951284770", email: "jets@baalvion.com" };

export type City = { code: string; city: string; lat: number; lon: number; region: "India" | "International"; airport: string; rwFt: number; elevFt: number; popular?: boolean };
// Airport name, position, longest runway and elevation come from the OurAirports public-domain database (checked Dec 2026).
// They are for planning only. The operator confirms the exact aircraft, runway, slot and permissions for every trip.
export const destinations: City[] = [
  { code: "BOM", city: "Mumbai", lat: 19.089, lon: 72.868, region: "India", airport: "Chhatrapati Shivaji Maharaj International Airport", rwFt: 11511, elevFt: 39, popular: true },
  { code: "VTZ", city: "Visakhapatnam", lat: 17.972, lon: 83.504, region: "India", airport: "Alluri Sitarama Raju International Airport", rwFt: 12467, elevFt: 188, popular: true },
  { code: "HYD", city: "Hyderabad", lat: 17.231, lon: 78.43, region: "India", airport: "Rajiv Gandhi International Airport", rwFt: 13976, elevFt: 2024, popular: true },
  { code: "DEL", city: "Delhi", lat: 28.556, lon: 77.095, region: "India", airport: "Indira Gandhi International Airport", rwFt: 14534, elevFt: 777, popular: true },
  { code: "BLR", city: "Bengaluru", lat: 13.198, lon: 77.706, region: "India", airport: "Kempegowda International Airport Bengaluru", rwFt: 13123, elevFt: 3000, popular: true },
  { code: "MAA", city: "Chennai", lat: 12.99, lon: 80.169, region: "India", airport: "Chennai International Airport", rwFt: 12011, elevFt: 52, popular: true },
  { code: "CCU", city: "Kolkata", lat: 22.654, lon: 88.448, region: "India", airport: "Netaji Subhash Chandra Bose International Airport", rwFt: 11919, elevFt: 16, popular: true },
  { code: "GOI", city: "Goa", lat: 15.38, lon: 73.833, region: "India", airport: "Goa Dabolim International Airport", rwFt: 11345, elevFt: 150, popular: true },
  { code: "AMD", city: "Ahmedabad", lat: 23.077, lon: 72.635, region: "India", airport: "Sardar Vallabh Patel International Airport", rwFt: 11499, elevFt: 189, popular: true },
  { code: "PNQ", city: "Pune", lat: 18.582, lon: 73.92, region: "India", airport: "Pune International Airport", rwFt: 10000, elevFt: 1942, popular: true },
  { code: "JAI", city: "Jaipur", lat: 26.824, lon: 75.812, region: "India", airport: "Jaipur International Airport", rwFt: 9177, elevFt: 1263, popular: true },
  { code: "UDR", city: "Udaipur", lat: 24.618, lon: 73.896, region: "India", airport: "Maharana Pratap Airport", rwFt: 7484, elevFt: 1684, popular: true },
  { code: "COK", city: "Kochi", lat: 10.151, lon: 76.401, region: "India", airport: "Cochin International Airport", rwFt: 11155, elevFt: 30, popular: true },
  { code: "IXL", city: "Leh", lat: 34.136, lon: 77.547, region: "India", airport: "Leh Kushok Bakula Rimpochee Airport", rwFt: 9040, elevFt: 10682, popular: true },
  { code: "IXC", city: "Chandigarh", lat: 30.674, lon: 76.788, region: "India", airport: "Shaheed Bhagat Singh International Airport", rwFt: 12467, elevFt: 1012 },
  { code: "LKO", city: "Lucknow", lat: 26.761, lon: 80.889, region: "India", airport: "Chaudhary Charan Singh International Airport", rwFt: 8996, elevFt: 410 },
  { code: "IDR", city: "Indore", lat: 22.721, lon: 75.801, region: "India", airport: "Devi Ahilya Bai Holkar International Airport", rwFt: 9035, elevFt: 1850 },
  { code: "NAG", city: "Nagpur", lat: 21.092, lon: 79.047, region: "India", airport: "Dr. Babasaheb Ambedkar International Airport", rwFt: 10500, elevFt: 1033 },
  { code: "BBI", city: "Bhubaneswar", lat: 20.251, lon: 85.815, region: "India", airport: "Biju Patnaik International Airport", rwFt: 9003, elevFt: 138 },
  { code: "RPR", city: "Raipur", lat: 21.18, lon: 81.739, region: "India", airport: "Swami Vivekananda Airport", rwFt: 6414, elevFt: 1041 },
  { code: "IXR", city: "Ranchi", lat: 23.314, lon: 85.322, region: "India", airport: "Birsa Munda Airport", rwFt: 8855, elevFt: 2148 },
  { code: "PAT", city: "Patna", lat: 25.591, lon: 85.088, region: "India", airport: "Jay Prakash Narayan Airport", rwFt: 6410, elevFt: 170 },
  { code: "GAU", city: "Guwahati", lat: 26.107, lon: 91.585, region: "India", airport: "Lokpriya Gopinath Bordoloi International Airport", rwFt: 9000, elevFt: 162 },
  { code: "SXR", city: "Srinagar", lat: 33.987, lon: 74.774, region: "India", airport: "Srinagar International Airport", rwFt: 12090, elevFt: 5429 },
  { code: "ATQ", city: "Amritsar", lat: 31.71, lon: 74.797, region: "India", airport: "Sri Guru Ram Das Ji International Airport", rwFt: 12000, elevFt: 756 },
  { code: "IXJ", city: "Jammu", lat: 32.689, lon: 74.838, region: "India", airport: "Jammu Airport", rwFt: 6700, elevFt: 996 },
  { code: "DED", city: "Dehradun", lat: 30.189, lon: 78.177, region: "India", airport: "Dehradun Jolly Grant Airport", rwFt: 7000, elevFt: 1831 },
  { code: "VNS", city: "Varanasi", lat: 25.452, lon: 82.863, region: "India", airport: "Lal Bahadur Shastri International Airport", rwFt: 9006, elevFt: 266 },
  { code: "AGR", city: "Agra", lat: 27.158, lon: 77.961, region: "India", airport: "Agra Airport / Agra Air Force Station", rwFt: 9000, elevFt: 551 },
  { code: "HJR", city: "Khajuraho", lat: 24.817, lon: 79.919, region: "India", airport: "Khajuraho Airport", rwFt: 7460, elevFt: 728 },
  { code: "JDH", city: "Jodhpur", lat: 26.251, lon: 73.049, region: "India", airport: "Jodhpur Airport", rwFt: 9005, elevFt: 717 },
  { code: "JSA", city: "Jaisalmer", lat: 26.889, lon: 70.865, region: "India", airport: "Jaisalmer Airport", rwFt: 9000, elevFt: 751 },
  { code: "BKB", city: "Bikaner", lat: 28.071, lon: 73.207, region: "India", airport: "Nal Airport", rwFt: 8960, elevFt: 750 },
  { code: "TRV", city: "Thiruvananthapuram", lat: 8.482, lon: 76.92, region: "India", airport: "Thiruvananthapuram International Airport", rwFt: 11148, elevFt: 15 },
  { code: "CCJ", city: "Kozhikode", lat: 11.136, lon: 75.955, region: "India", airport: "Calicut International Airport", rwFt: 9383, elevFt: 342 },
  { code: "CJB", city: "Coimbatore", lat: 11.03, lon: 77.043, region: "India", airport: "Coimbatore International Airport", rwFt: 8480, elevFt: 1324 },
  { code: "IXM", city: "Madurai", lat: 9.835, lon: 78.093, region: "India", airport: "Madurai Airport", rwFt: 5990, elevFt: 459 },
  { code: "IXE", city: "Mangaluru", lat: 12.955, lon: 74.887, region: "India", airport: "Mangaluru International Airport", rwFt: 8035, elevFt: 337 },
  { code: "MYQ", city: "Mysuru", lat: 12.23, lon: 76.654, region: "India", airport: "Mysore Airport", rwFt: 5709, elevFt: 2349 },
  { code: "HBX", city: "Hubballi", lat: 15.361, lon: 75.082, region: "India", airport: "Hubballi Airport", rwFt: 5479, elevFt: 2171 },
  { code: "IXG", city: "Belagavi", lat: 15.859, lon: 74.618, region: "India", airport: "Belagavi Airport", rwFt: 7546, elevFt: 2487 },
  { code: "TIR", city: "Tirupati", lat: 13.632, lon: 79.54, region: "India", airport: "Tirupati International Airport", rwFt: 12500, elevFt: 350 },
  { code: "VGA", city: "Vijayawada", lat: 16.53, lon: 80.805, region: "India", airport: "Vijayawada International Airport", rwFt: 11023, elevFt: 82 },
  { code: "RJA", city: "Rajahmundry", lat: 17.106, lon: 81.813, region: "India", airport: "Rajahmundry Airport", rwFt: 10384, elevFt: 151 },
  { code: "PNY", city: "Puducherry", lat: 11.968, lon: 79.812, region: "India", airport: "Pondicherry Airport", rwFt: 4921, elevFt: 134 },
  { code: "IXZ", city: "Port Blair", lat: 11.64, lon: 92.729, region: "India", airport: "Veer Savarkar International Airport / INS Utkrosh", rwFt: 10795, elevFt: 13 },
  { code: "IXB", city: "Bagdogra (Darjeeling)", lat: 26.681, lon: 88.329, region: "India", airport: "Bagdogra Airport", rwFt: 9035, elevFt: 412 },
  { code: "KUU", city: "Kullu-Manali", lat: 31.877, lon: 77.154, region: "India", airport: "Kullu Manali Airport", rwFt: 3690, elevFt: 3573 },
  { code: "SLV", city: "Shimla", lat: 31.082, lon: 77.068, region: "India", airport: "Shimla Airport", rwFt: 4035, elevFt: 5072 },
  { code: "DIB", city: "Dibrugarh", lat: 27.484, lon: 95.017, region: "India", airport: "Dibrugarh Airport", rwFt: 6000, elevFt: 362 },
  { code: "IMF", city: "Imphal", lat: 24.76, lon: 93.897, region: "India", airport: "Bir Tikendrajit International Airport", rwFt: 9009, elevFt: 2540 },
  { code: "IXA", city: "Agartala", lat: 23.887, lon: 91.24, region: "India", airport: "Agartala - Maharaja Bir Bikram Airport", rwFt: 7500, elevFt: 46 },
  { code: "IXU", city: "Aurangabad", lat: 19.863, lon: 75.396, region: "India", airport: "Aurangabad Airport", rwFt: 9314, elevFt: 1911 },
  { code: "ISK", city: "Nashik", lat: 20.119, lon: 73.913, region: "India", airport: "Nashik International Airport", rwFt: 9843, elevFt: 1900 },
  { code: "KLH", city: "Kolhapur", lat: 16.665, lon: 74.289, region: "India", airport: "Kolhapur Airport", rwFt: 6332, elevFt: 1996 },
  { code: "BHO", city: "Bhopal", lat: 23.288, lon: 77.337, region: "India", airport: "Raja Bhoj International Airport", rwFt: 9022, elevFt: 1711 },
  { code: "GWL", city: "Gwalior", lat: 26.293, lon: 78.228, region: "India", airport: "Gwalior Airport", rwFt: 9000, elevFt: 617 },
  { code: "JLR", city: "Jabalpur", lat: 23.178, lon: 80.052, region: "India", airport: "Jabalpur Airport", rwFt: 9022, elevFt: 1624 },
  { code: "KNU", city: "Kanpur", lat: 26.404, lon: 80.41, region: "India", airport: "Kanpur Airport", rwFt: 9000, elevFt: 410 },
  { code: "IXD", city: "Prayagraj", lat: 25.44, lon: 81.734, region: "India", airport: "Prayagraj Airport", rwFt: 8400, elevFt: 322 },
  { code: "GOP", city: "Gorakhpur", lat: 26.74, lon: 83.45, region: "India", airport: "Gorakhpur Airport", rwFt: 9000, elevFt: 259 },
  { code: "GAY", city: "Gaya", lat: 24.744, lon: 84.951, region: "India", airport: "Gaya Airport", rwFt: 7500, elevFt: 380 },
  { code: "JGA", city: "Jamnagar", lat: 22.465, lon: 70.013, region: "India", airport: "Jamnagar Airport", rwFt: 8242, elevFt: 69 },
  { code: "RAJ", city: "Rajkot", lat: 22.309, lon: 70.78, region: "India", airport: "Rajkot Airport", rwFt: 6040, elevFt: 441 },
  { code: "STV", city: "Surat", lat: 21.116, lon: 72.743, region: "India", airport: "Surat International Airport", rwFt: 9530, elevFt: 16 },
  { code: "BDQ", city: "Vadodara", lat: 22.336, lon: 73.226, region: "India", airport: "Vadodara International Airport", rwFt: 8100, elevFt: 129 },
  { code: "DIU", city: "Diu", lat: 20.714, lon: 70.922, region: "India", airport: "Diu Airport", rwFt: 5980, elevFt: 31 },
  { code: "IXY", city: "Kandla (Gandhidham)", lat: 23.113, lon: 70.1, region: "India", airport: "Kandla Airport", rwFt: 4997, elevFt: 96 },
  { code: "KQH", city: "Ajmer (Kishangarh)", lat: 26.591, lon: 74.813, region: "India", airport: "Kishangarh Airport Ajmer", rwFt: 7060, elevFt: 0 },
  { code: "DXB", city: "Dubai", lat: 25.25, lon: 55.371, region: "International", airport: "Dubai International Airport", rwFt: 14590, elevFt: 62, popular: true },
  { code: "AUH", city: "Abu Dhabi", lat: 24.441, lon: 54.649, region: "International", airport: "Zayed International Airport", rwFt: 13471, elevFt: 88, popular: true },
  { code: "DOH", city: "Doha", lat: 25.273, lon: 51.608, region: "International", airport: "Hamad International Airport", rwFt: 15912, elevFt: 13, popular: true },
  { code: "MLE", city: "Male (Maldives)", lat: 4.192, lon: 73.529, region: "International", airport: "Velana International Airport", rwFt: 11155, elevFt: 6, popular: true },
  { code: "SIN", city: "Singapore", lat: 1.35, lon: 103.994, region: "International", airport: "Singapore Changi Airport", rwFt: 13123, elevFt: 22, popular: true },
  { code: "BKK", city: "Bangkok", lat: 13.681, lon: 100.747, region: "International", airport: "Suvarnabhumi Airport", rwFt: 13123, elevFt: 5, popular: true },
  { code: "LHR", city: "London", lat: 51.471, lon: -0.46, region: "International", airport: "London Heathrow Airport", rwFt: 12799, elevFt: 83, popular: true },
  { code: "GVA", city: "Geneva", lat: 46.238, lon: 6.109, region: "International", airport: "Geneva International Airport", rwFt: 12795, elevFt: 1411, popular: true },
  { code: "MCT", city: "Muscat", lat: 23.6, lon: 58.285, region: "International", airport: "Muscat International Airport", rwFt: 13386, elevFt: 48 },
  { code: "RUH", city: "Riyadh", lat: 24.958, lon: 46.699, region: "International", airport: "King Khalid International Airport", rwFt: 13796, elevFt: 2049 },
  { code: "BAH", city: "Bahrain", lat: 26.267, lon: 50.638, region: "International", airport: "Bahrain International Airport", rwFt: 12979, elevFt: 6 },
  { code: "KWI", city: "Kuwait", lat: 29.224, lon: 47.97, region: "International", airport: "Kuwait International Airport", rwFt: 15026, elevFt: 206 },
  { code: "CMB", city: "Colombo", lat: 7.181, lon: 79.884, region: "International", airport: "Bandaranaike International Colombo Airport", rwFt: 10991, elevFt: 30 },
  { code: "KTM", city: "Kathmandu", lat: 27.697, lon: 85.359, region: "International", airport: "Tribhuvan International Airport", rwFt: 10991, elevFt: 4390 },
  { code: "HKT", city: "Phuket", lat: 8.113, lon: 98.317, region: "International", airport: "Phuket International Airport", rwFt: 10171, elevFt: 82 },
  { code: "KUL", city: "Kuala Lumpur", lat: 2.746, lon: 101.71, region: "International", airport: "Kuala Lumpur International Airport", rwFt: 13530, elevFt: 69 },
  { code: "HKG", city: "Hong Kong", lat: 22.312, lon: 113.915, region: "International", airport: "Hong Kong International Airport", rwFt: 12467, elevFt: 28 },
  { code: "DPS", city: "Bali", lat: -8.748, lon: 115.167, region: "International", airport: "Denpasar I Gusti Ngurah Rai International Airport", rwFt: 9790, elevFt: 14 },
  { code: "ZRH", city: "Zurich", lat: 47.458, lon: 8.548, region: "International", airport: "Zürich Airport", rwFt: 12139, elevFt: 1417 },
  { code: "CDG", city: "Paris", lat: 49.009, lon: 2.554, region: "International", airport: "Charles de Gaulle International Airport", rwFt: 13829, elevFt: 392 },
  { code: "NCE", city: "Nice", lat: 43.658, lon: 7.216, region: "International", airport: "Nice-Côte d'Azur Airport", rwFt: 9721, elevFt: 12 },
  { code: "FRA", city: "Frankfurt", lat: 50.027, lon: 8.558, region: "International", airport: "Frankfurt Main Airport", rwFt: 13123, elevFt: 364 },
  { code: "MXP", city: "Milan", lat: 45.631, lon: 8.728, region: "International", airport: "Milan Malpensa International Airport", rwFt: 12861, elevFt: 768 },
  { code: "IST", city: "Istanbul", lat: 41.275, lon: 28.732, region: "International", airport: "İstanbul Airport", rwFt: 13451, elevFt: 325 },
  { code: "JFK", city: "New York", lat: 40.639, lon: -73.779, region: "International", airport: "John F. Kennedy International Airport", rwFt: 14511, elevFt: 13 },
  { code: "MRU", city: "Mauritius", lat: -20.43, lon: 57.684, region: "International", airport: "Sir Seewoosagur Ramgoolam International Airport", rwFt: 11056, elevFt: 186 },
  { code: "SEZ", city: "Seychelles", lat: -4.674, lon: 55.522, region: "International", airport: "Seychelles International Airport", rwFt: 9800, elevFt: 10 },
  { code: "NBO", city: "Nairobi", lat: -1.319, lon: 36.928, region: "International", airport: "Jomo Kenyatta International Airport", rwFt: 13507, elevFt: 5330 },
];
export const bases: City[] = destinations.slice(0, 3);
// Quick-pick departure airports from several regions. Any airport in the world can still be searched.
export const hubs = ["BOM", "HYD", "VTZ", "DXB", "LHR", "JFK", "SIN", "CDG"];
// Real counts from the OurAirports data in public/airports.json (6,862 airports in 234 countries and territories).
export const coverage = { airports: 6862, countries: 234 };

// Indicative minimum runway (ft) for each class, with a simple altitude correction. Hot days, wet runways and obstacles need more.
export const classMinRunway: [string, number][] = [["Light jet", 3500], ["Midsize", 4500], ["Super-midsize", 5000], ["Heavy jet", 6000], ["Ultra-long-range", 6500]];
export function airportNotes(c: City) {
  const eff = c.rwFt / (1 + 0.07 * (c.elevFt / 1000)); // about 7% more runway needed per 1,000 ft of elevation
  const ok = classMinRunway.filter(([, ft]) => eff >= ft).map(([n]) => n);
  const notes: string[] = [];
  if (c.rwFt < 5000) notes.push("Short runway: confirm aircraft type with your broker.");
  if (c.elevFt >= 4500) notes.push("High-altitude airport: payload and range are reduced.");
  return { ok, notes, m: Math.round(c.rwFt * 0.3048) };
}

// Typical figures for each class of aircraft — indicative only; the broker confirms the exact aircraft.
export const categories = [
  { name: "Light jet", seats: "up to 7", seatsN: 7, range: 3000, cruise: 780, length: 0.62, ex: "Typical of the Phenom 300 and Citation CJ class", best: "City-to-city hops" },
  { name: "Midsize", seats: "up to 9", seatsN: 9, range: 4500, cruise: 820, length: 0.72, ex: "Typical of the Citation Latitude and Learjet 75 class", best: "Regional trips" },
  { name: "Super-midsize", seats: "up to 10", seatsN: 10, range: 6000, cruise: 850, length: 0.8, ex: "Typical of the Challenger 350 and Praetor 600 class", best: "Longer legs, more room" },
  { name: "Heavy jet", seats: "up to 14", seatsN: 14, range: 8000, cruise: 880, length: 0.9, ex: "Typical of the Legacy 650 and Gulfstream G450 class", best: "Intercontinental routes" },
  { name: "Ultra-long-range", seats: "up to 16", seatsN: 16, range: 12500, cruise: 900, length: 1, ex: "Typical of the Global 7500 and Gulfstream G650 class", best: "Nonstop across oceans" },
  { name: "Airliner / VIP", seats: "16+", seatsN: 19, range: 9000, cruise: 850, length: 1.12, ex: "Airliner-based VIP configurations", best: "Delegations and large groups" },
];

export const ways = [
  { k: "01", title: "On demand", body: "Any aircraft, quoted trip by trip. Tell us where and when; we bring options with all-in prices." },
  { k: "02", title: "Flight card", body: "Pre-paid hours at a fixed rate, with guaranteed availability on notice. Terms confirmed in your quote." },
  { k: "03", title: "Empty legs", body: "Repositioning flights at reduced fares, shared with you the moment they appear." },
];

export const steps = [
  { k: "01", title: "Tell us the trip", body: "Cities, dates, passengers. The form takes a minute; or message the concierge." },
  { k: "02", title: "We source aircraft", body: "We ask licensed operators what is available and suitable for your route and group." },
  { k: "03", title: "Compare options", body: "You receive options with all-in prices, so you can compare like with like." },
  { k: "04", title: "Confirm and fly", body: "Once you approve, we handle the paperwork, catering and ground transport." },
];
export const faqs = [
  { q: "Do you own the aircraft?", a: "No. We are a broker. Flights are operated by licensed operators, and we choose the aircraft that fits your trip rather than the one we happen to own." },
  { q: "How is the price decided?", a: "Each quote is for your specific trip: route, aircraft, dates and any extras. Your quote lists what is included so you can compare it with other options." },
  { q: "How early do I need to book?", a: "Tell us as soon as you know. Short-notice trips are possible depending on availability; contact the concierge to check." },
  { q: "Can I fly from a country other than India?", a: "Yes. Departures and destinations can be any airport in any country. Tell us the two airports; we source aircraft and operators that suit that route." },
  { q: "Do you arrange international trips?", a: "Yes. For trips that cross borders we work out the permits, handling and documents your route needs, and tell you what each passenger must carry." },
  { q: "Are you a licensed airline?", a: "No. We are a charter broker. Every flight is operated by an operator holding the permits that flight needs, and your quote names that operator before you pay." },
  { q: "How do I pay?", a: "Payment terms are written in your quote. We do not ask for payment until you have read and accepted it." },
  { q: "Does asking for a quote cost anything?", a: "No. Requesting a quote is free and creates no obligation." },
  { q: "Can I bring luggage, pets or a larger group?", a: "Usually yes, and it affects which aircraft we suggest. Put it in the notes on your request and we will confirm." },
  { q: "What are empty legs?", a: "Repositioning flights that would otherwise fly empty. They can cost less, but the route and time are fixed by the operator." },
];

// ---- Photos (all free-licence, from Wikimedia Commons; credits are shown next to each photo) ----
const cc = { by2: ["CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"], sa3: ["CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"], pd: ["Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"] } as const;
const file = (n: string) => "https://commons.wikimedia.org/wiki/File:" + n;
export type Photo = { src: string; alt: string; cap: string; author: string; lic: string; licUrl: string; page: string; ratio: string };
export const photos: Record<"Exterior" | "Cabin" | "Cockpit", Photo[]> = {
  Exterior: [
    { src: "/img/exterior-1.jpg", alt: "A Gulfstream G650 business jet lifting off from a runway", cap: "Ultra-long-range: Gulfstream G650", author: "Steve Lynes", lic: cc.by2[0], licUrl: cc.by2[1], page: file("EGLF_-_Gulfstream_G650_-_VP-BCT_(28667476567).jpg"), ratio: "3/2" },
    { src: "/img/exterior-2.jpg", alt: "An Embraer Phenom 300 light jet on the ramp with its cabin door open under a blue sky", cap: "Light jet: Embraer Phenom 300", author: "JetRequest.com", lic: cc.sa3[0], licUrl: cc.sa3[1], page: file("Embraer_Phenom_300_exterior_with_clouds.jpg"), ratio: "3/2" },
  ],
  Cabin: [
    { src: "/img/cabin-1.jpg", alt: "Leather club seats facing each other along the aisle of a midsize business jet cabin", cap: "Midsize cabin: Learjet 45 XR", author: "JetRequest.com", lic: cc.sa3[0], licUrl: cc.sa3[1], page: file("Bombardier_Learjet_45_XR_interior.JPG"), ratio: "3/4" },
    { src: "/img/cabin-2.jpg", alt: "Business jet cabin looking toward the cockpit, with oval windows and wood-finish side panels", cap: "Seats, tables and windows", author: "JetRequest.com", lic: cc.sa3[0], licUrl: cc.sa3[1], page: file("Bombardier_Learjet_45_XR_interior_3.JPG"), ratio: "3/4" },
  ],
  Cockpit: [
    { src: "/img/cockpit-1.jpg", alt: "Glass cockpit of a Cessna Citation X with large display screens and two control yokes", cap: "Flight deck: Cessna Citation X", author: "JetRequest.com", lic: cc.sa3[0], licUrl: cc.sa3[1], page: file("Cessna_Citation_X_cockpit.jpg"), ratio: "3/2" },
    { src: "/img/cockpit-2.jpg", alt: "Cockpit of a Cessna CJ1 light jet showing instruments and the pilot's control yoke", cap: "Flight deck: Cessna CJ1", author: "Wikimedia Commons user Piper J-3 Cub", lic: cc.pd[0], licUrl: cc.pd[1], page: file("Cockpit_of_a_Cessna_CJ1.JPG"), ratio: "4/3" },
  ],
};

// ---- Trust ----
export const trustBar = [
  { t: "Licensed operators only", d: "Every aircraft comes from an operator holding the permits the flight needs." },
  { t: "One all-in quote", d: "Your quote lists what is included, so options compare like with like." },
  { t: "Any airport, worldwide", d: "Depart from any country and land in any country. Both ends are your choice." },
  { t: "A person, any hour", d: "A named broker handles your trip from request to landing." },
];
export const vetting = [
  { t: "Permits", d: "A valid operating permit for the flight. For example, in India a DGCA non-scheduled operator permit; elsewhere the equivalent from that country's regulator." },
  { t: "Insurance", d: "Cover that is appropriate for carrying charter passengers." },
  { t: "Aircraft", d: "Airworthy and maintained under the operator's approved programme." },
  { t: "Crew", d: "Licensed, current and trained on the aircraft type." },
  { t: "Record", d: "Safety history and audit results reviewed where they are available." },
  { t: "Independent ratings", d: "Where an operator holds a third-party safety audit rating (such as ARGUS, Wyvern or IS-BAO), we look at it." },
];
export const promises = [
  { t: "No hidden fees", d: "Your quote states what is and is not included, before you decide." },
  { t: "No pressure", d: "Compare options at your own pace. Asking for a quote costs nothing." },
  { t: "Plain terms", d: "Cancellation and payment terms are written in your quote, not buried." },
  { t: "Know your aircraft", d: "The operator and aircraft type are named in your quote before you pay." },
  { t: "Pay after you accept", d: "We do not ask for payment until you have read and accepted a written quote." },
  { t: "Your data stays yours", d: "Shared only with the operators needed to quote or fly your trip." },
];
export const intl = [
  { t: "Permits and permissions", d: "Landing, overflight and any special permissions the route needs." },
  { t: "Customs and immigration", d: "Guidance on documents for every passenger, and arrival arrangements at the airport." },
  { t: "Airport and ground handling", d: "Handling agents, fuel, catering and ground transport at both ends." },
  { t: "Weather, runway and hours", d: "We check weather, runway length and airport operating hours against the aircraft before we quote." },
];
export const compare = {
  cols: ["Baalvion Jets (broker)", "Owning an aircraft", "Scheduled airline"],
  rows: [
    ["Choice of aircraft", "Matched to each trip", "One aircraft", "Airline's fleet"],
    ["Upfront commitment", "None, pay per trip", "Large purchase and running costs", "None"],
    ["Departure time", "Set by you", "Set by you", "Set by the airline"],
    ["Airports", "Many private-aviation airfields", "Many private-aviation airfields", "Main commercial airports"],
    ["Who handles operations", "Your broker", "You or a management company", "The airline"],
  ],
};
