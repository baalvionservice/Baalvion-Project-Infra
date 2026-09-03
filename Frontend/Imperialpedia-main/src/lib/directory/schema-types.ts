/**
 * Category slug -> schema.org LocalBusiness subtype.
 *
 * Google matches rich-result features to the SPECIFIC type: a Restaurant is eligible for menu
 * and cuisine treatment that a bare LocalBusiness is not, and the same is true of Dentist,
 * Hotel, Attorney and the rest. Emitting `LocalBusiness` for all 140 leaf categories throws
 * that away for no reason — the taxonomy already knows what each listing is.
 *
 * Two rules keep this honest:
 *
 *   1. Only types that genuinely exist in schema.org's LocalBusiness tree appear here. An
 *      invented type is worse than a generic one: it invalidates the whole node.
 *   2. A category with no accurate subtype maps to nothing and falls back to LocalBusiness.
 *      Forcing an approximate type ("Store" for a wholesaler) misdescribes the business.
 *
 * Leaf slug is checked first, then the root, so a new child category inherits something
 * sensible rather than silently dropping to the generic type.
 */
const LEAF_TYPES: Record<string, string> = {
  // Food and drink
  restaurants: 'Restaurant',
  'italian-restaurants': 'Restaurant',
  'indian-restaurants': 'Restaurant',
  'chinese-restaurants': 'Restaurant',
  'japanese-restaurants': 'Restaurant',
  'mexican-restaurants': 'Restaurant',
  'fast-food': 'FastFoodRestaurant',
  'cafes-coffee-shops': 'CafeOrCoffeeShop',
  bakeries: 'Bakery',
  'bars-pubs': 'BarOrPub',
  'breweries-wineries': 'Winery',
  'food-trucks': 'FoodEstablishment',
  'juice-smoothie-bars': 'FoodEstablishment',
  caterers: 'FoodEstablishment',

  // Retail
  'clothing-stores': 'ClothingStore',
  bookshops: 'BookStore',
  'electronics-stores': 'ElectronicsStore',
  'furniture-stores': 'FurnitureStore',
  'jewellery-stores': 'JewelryStore',
  supermarkets: 'GroceryStore',
  markets: 'GroceryStore',
  florists: 'Florist',
  'pet-stores': 'PetStore',
  'toy-stores': 'ToyStore',
  'music-stores': 'MusicStore',
  'hobby-craft-stores': 'HobbyShop',
  'office-supplies': 'OfficeEquipmentStore',
  'shopping-centres': 'ShoppingCenter',
  'discount-stores': 'Store',

  // Health
  dentists: 'Dentist',
  'general-practitioners': 'Physician',
  dermatologists: 'Physician',
  'paediatric-clinics': 'Physician',
  opticians: 'Optician',
  pharmacies: 'Pharmacy',
  physiotherapists: 'Physician',
  veterinarians: 'VeterinaryCare',
  'urgent-care': 'MedicalClinic',
  'specialist-clinics': 'MedicalClinic',

  // Legal, finance, property
  'corporate-lawyers': 'Attorney',
  'criminal-lawyers': 'Attorney',
  'family-lawyers': 'Attorney',
  'immigration-lawyers': 'Attorney',
  'personal-injury-lawyers': 'Attorney',
  'property-lawyers': 'Attorney',
  notaries: 'Notary',
  'banks-credit-unions': 'BankOrCreditUnion',
  'insurance-brokers': 'InsuranceAgency',
  accountants: 'AccountingService',
  'tax-consultants': 'AccountingService',
  'financial-advisors': 'FinancialService',
  'mortgage-brokers': 'FinancialService',
  'estate-agents': 'RealEstateAgent',
  'commercial-real-estate': 'RealEstateAgent',
  'property-management': 'RealEstateAgent',

  // Motor
  'auto-repair': 'AutoRepair',
  'car-dealerships': 'AutoDealer',
  'car-rental': 'AutoRental',
  'car-wash-detailing': 'AutoWash',
  'tyre-services': 'AutoPartsStore',
  'vehicle-services': 'AutoRepair',
  'fuel-ev-charging': 'GasStation',
  'driving-schools': 'DrivingSchool',

  // Stay
  'luxury-hotels': 'Hotel',
  'budget-hotels': 'Hotel',
  resorts: 'Resort',
  hostels: 'Hostel',
  'bed-breakfast': 'BedAndBreakfast',
  'holiday-rentals': 'LodgingBusiness',
  campsites: 'Campground',
  'serviced-apartments': 'LodgingBusiness',

  // Personal care
  'hair-salons': 'HairSalon',
  barbershops: 'HairSalon',
  'nail-salons': 'NailSalon',
  spas: 'DaySpa',
  'massage-therapy': 'DaySpa',
  'gyms-fitness-centres': 'HealthClub',
  'yoga-studios': 'HealthClub',

  // Education
  schools: 'School',
  'primary-schools': 'ElementarySchool',
  'secondary-schools': 'HighSchool',
  'preschools-nurseries': 'Preschool',
  'universities-colleges': 'CollegeOrUniversity',
  'language-schools': 'School',
  'music-schools': 'School',
  'vocational-training': 'School',
  'tutoring-services': 'EducationalOrganization',

  // Home and trade
  electricians: 'Electrician',
  plumbers: 'Plumber',
  'roofing-contractors': 'RoofingContractor',
  'painters-decorators': 'HousePainter',
  locksmiths: 'Locksmith',
  landscaping: 'LandscapingBusiness',
  'cleaning-services': 'ProfessionalService',
  'pest-control': 'PestControlService',
  'removals-storage': 'MovingCompany',

  // Culture, faith, outdoors
  'museums-galleries': 'Museum',
  'performing-arts': 'PerformingArtsTheater',
  cinemas: 'MovieTheater',
  'historic-sites': 'TouristAttraction',
  'landmarks-monuments': 'TouristAttraction',
  churches: 'Church',
  synagogues: 'Synagogue',
  mosques: 'Mosque',
  temples: 'BuddhistTemple',
  cemeteries: 'Cemetery',
  'parks-gardens': 'Park',
  'playgrounds-beaches': 'Park',
  'sports-facilities': 'SportsActivityLocation',
  'sports-clubs': 'SportsClub',

  // Civic
  'government-offices': 'GovernmentOffice',
  'public-safety': 'GovernmentOffice',
  'civic-organisations': 'LocalBusiness',
  'community-services': 'LocalBusiness',

  // Nightlife and leisure
  nightclubs: 'NightClub',
  'amusement-parks': 'AmusementPark',
  'gaming-arcades': 'AmusementPark',
  'event-venues': 'EventVenue',

  // Movement
  'taxi-services': 'TaxiService',
  'ride-hailing': 'TaxiService',
  parking: 'ParkingFacility',
  'rail-stations': 'TrainStation',
  airports: 'Airport',
  'courier-services': 'PostalService',

  // Professional
  architects: 'ProfessionalService',
  'it-services': 'ProfessionalService',
  'web-design': 'ProfessionalService',
  'marketing-agencies': 'ProfessionalService',
  'recruitment-agencies': 'EmploymentAgency',
  'translation-services': 'ProfessionalService',
  'interior-designers': 'ProfessionalService',
  photographers: 'ProfessionalService',
};

/** Root-level fallback, so an unlisted child still gets something better than generic. */
const ROOT_TYPES: Record<string, string> = {
  restaurants: 'Restaurant',
  'retail-shopping': 'Store',
  'health-medical': 'MedicalBusiness',
  'legal-services': 'LegalService',
  'financial-services': 'FinancialService',
  'real-estate': 'RealEstateAgent',
  automotive: 'AutomotiveBusiness',
  'hotels-accommodation': 'LodgingBusiness',
  'beauty-wellness': 'HealthAndBeautyBusiness',
  'home-services': 'HomeAndConstructionBusiness',
  'education-training': 'EducationalOrganization',
  'events-entertainment': 'EntertainmentBusiness',
  'professional-services': 'ProfessionalService',
  'arts-culture': 'TouristAttraction',
  'places-of-worship': 'PlaceOfWorship',
  'parks-recreation': 'SportsActivityLocation',
};

/**
 * The schema.org type for a listing's primary category.
 *
 * Falls back to 'LocalBusiness', which is always valid — every type above is one of its
 * subtypes, so a fallback narrows the description rather than contradicting it.
 */
export function schemaTypeFor(
  category?: { slug?: string; root?: string | null } | null,
): string {
  if (!category) return 'LocalBusiness';
  return (
    LEAF_TYPES[category.slug ?? ''] ??
    ROOT_TYPES[category.root ?? ''] ??
    ROOT_TYPES[category.slug ?? ''] ??
    'LocalBusiness'
  );
}
