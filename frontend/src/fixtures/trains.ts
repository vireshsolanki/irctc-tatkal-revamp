import type { AvailabilityDay, Passenger, PaymentMethod, SavedRoute, Train } from "@/lib/contract";

const firstDay = "2026-08-29";

const availability = (values: Array<[AvailabilityDay["state"], string, number | null]>): AvailabilityDay[] => values.map(([state, value, confirmChance], index) => {
  const day = new Date(`${firstDay}T00:00:00+05:30`);
  day.setDate(day.getDate() + index);
  return { date: day.toISOString().slice(0, 10), state, value, confirmChance };
});

export const trains: Train[] = [
  {
    id: "20686", number: "20686", name: "GANDHIDHAM EXP", from: "YESVANTPUR JN", to: "SURAT",
    departure: "00:03", arrival: "01:38", duration: "25:35", runsOn: [0, 1, 2, 3, 4, 5, 6], illustrative: true,
    classes: [{ code: "SL", label: "Sleeper", fare: 680, availability: availability([["CLOSED", "Not open", null], ["WL", "WL 107", 40], ["WL", "WL 65", 62], ["WL", "WL 148", 22], ["WL", "WL 60", 65], ["RAC", "RAC 62", 83], ["AVL", "AVL 24", 96]]) }],
    schedule: [
      { code: "SBC", name: "KSR Bengaluru", time: "23:50", dayOffset: 1 },
      { code: "YPR", name: "Yesvantpur Jn", time: "00:03", dayOffset: 2 },
      { code: "TK", name: "Tumakuru", time: "00:49", dayOffset: 2 },
      { code: "TTR", name: "Tiptur", time: "01:35", dayOffset: 2 },
      { code: "ST", name: "Surat", time: "01:38", dayOffset: 3 },
      { code: "BRC", name: "Vadodara", time: "04:12", dayOffset: 3 },
      { code: "ADI", name: "Ahmedabad", time: "07:20", dayOffset: 3 },
      { code: "GIMB", name: "Gandhidham", time: "12:45", dayOffset: 3 },
    ],
  },
  {
    id: "22998", number: "22998", name: "SURAT SUPERFAST", from: "YESVANTPUR JN", to: "SURAT",
    departure: "21:15", arrival: "19:45", duration: "22:30", runsOn: [1, 2, 4, 5, 6], illustrative: true,
    classes: [
      { code: "3A", label: "AC 3-Tier", fare: 1810, availability: availability([["CLOSED", "Not open", null], ["WL", "WL 12", 71], ["WL", "WL 18", 64], ["RAC", "RAC 8", 85], ["AVL", "AVL 6", 97], ["AVL", "AVL 31", 99], ["AVL", "AVL 120", 99]]) },
      { code: "2A", label: "AC 2-Tier", fare: 2565, availability: availability([["CLOSED", "Not open", null], ["WL", "WL 4", 78], ["WL", "WL 9", 70], ["RAC", "RAC 2", 88], ["AVL", "AVL 3", 98], ["AVL", "AVL 14", 99], ["AVL", "AVL 46", 99]]) },
    ],
    schedule: [
      { code: "SBC", name: "KSR Bengaluru", time: "20:40", dayOffset: 1 },
      { code: "YPR", name: "Yesvantpur Jn", time: "21:15", dayOffset: 1 },
      { code: "DVG", name: "Davangere", time: "00:55", dayOffset: 2 },
      { code: "BGM", name: "Belagavi", time: "05:10", dayOffset: 2 },
      { code: "PNVL", name: "Panvel", time: "14:35", dayOffset: 2 },
      { code: "ST", name: "Surat", time: "19:45", dayOffset: 2 },
      { code: "BRC", name: "Vadodara", time: "22:10", dayOffset: 2 },
      { code: "RTM", name: "Ratlam", time: "03:50", dayOffset: 3 },
    ],
  },
  {
    id: "16588", number: "16588", name: "MUMBAI EXPRESS", from: "YESVANTPUR JN", to: "SURAT",
    departure: "06:40", arrival: "13:30", duration: "30:50", runsOn: [0, 1, 2, 3, 4, 5, 6], illustrative: true,
    classes: [
      { code: "SL", label: "Sleeper", fare: 615, availability: availability([["CLOSED", "Not open", null], ["RAC", "RAC 14", 80], ["WL", "WL 22", 68], ["WL", "WL 41", 51], ["RAC", "RAC 9", 84], ["AVL", "AVL 58", 98], ["AVL", "AVL 210", 99]]) },
      { code: "3A", label: "AC 3-Tier", fare: 1610, availability: availability([["CLOSED", "Not open", null], ["WL", "WL 35", 55], ["WL", "WL 28", 60], ["WL", "WL 52", 42], ["WL", "WL 16", 68], ["RAC", "RAC 4", 87], ["AVL", "AVL 12", 96]]) },
    ],
    schedule: [
      { code: "SBC", name: "KSR Bengaluru", time: "06:05", dayOffset: 1 },
      { code: "YPR", name: "Yesvantpur Jn", time: "06:40", dayOffset: 1 },
      { code: "TK", name: "Tumakuru", time: "07:30", dayOffset: 1 },
      { code: "MRJ", name: "Miraj", time: "16:20", dayOffset: 1 },
      { code: "PUNE", name: "Pune", time: "23:50", dayOffset: 1 },
      { code: "NKI", name: "Nashik Road", time: "05:35", dayOffset: 2 },
      { code: "ST", name: "Surat", time: "13:30", dayOffset: 2 },
      { code: "BVI", name: "Borivali", time: "20:45", dayOffset: 2 },
      { code: "BDTS", name: "Bandra Terminus", time: "21:40", dayOffset: 2 },
    ],
  },
];

export const savedPassengers: Passenger[] = [
  { id: "anita", name: "Anita Rao", age: 34, type: "Adult" },
  { id: "ravi", name: "Ravi Rao", age: 38, type: "Adult" },
  { id: "meera", name: "Meera Rao", age: 62, type: "Adult" },
  { id: "arjun", name: "Arjun Rao", age: 8, type: "Child" },
];

export const paymentMethods: PaymentMethod[] = [
  { id: "railwallet-primary", label: "RailWallet", detail: "RailwayCoins" },
];

export const savedRoutes: SavedRoute[] = [
  { label: "Yesvantpur → Surat", from: "YPR", to: "ST" },
  { label: "Bengaluru → Mumbai", from: "SBC", to: "CSMT" },
  { label: "Delhi → Jaipur", from: "NDLS", to: "JP" },
];

export const firstAvailabilityDate = firstDay;
export const illustrativeBerth = { coach: "B2", berth: 42 };
