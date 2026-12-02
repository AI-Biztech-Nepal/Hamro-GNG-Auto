
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://hamroauto.com.np'
).replace(/\/$/, '');

export const GOOGLE_PLACE_ID = 'ChIJcRmLdk4b6zkRI2pToermlUw';

/** The showroom's Google review page (same link the Offers backend hands out as `review_url`). */
export const GOOGLE_REVIEW_URL = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;

/** The showroom's Google Business Profile on Maps (reviews, photos, directions), built from the same place id. */
export const GOOGLE_PROFILE_URL =
  `https://www.google.com/maps/search/?api=1&query=Hamro%20G%26G%20Auto%20Enterprises&query_place_id=${GOOGLE_PLACE_ID}`;

export const CONTACT_INFO = {
  phone: '9860087161',
  whatsapp: '9779851076875', // wa.me wants the country code; without +977 it dials a wrong number
  email: 'chandan9808027608@gmail.com',
  address: 'Nayabasti, Boudha',
  addressLocality: 'Kathmandu',
  region: 'Bagmati Province',
  country: 'NP',
  geo: { lat: 27.7114563, lng: 85.3689337 }, // showroom pin on Google Maps
  mapsLink: 'https://maps.app.goo.gl/HVmWQXMgEefpc5rP7',
  businessName: 'G&G AUTO Enterprises',
  /** The registered company name (as on the registration certificate): shown wherever the legal owner is named. */
  legalName: 'Hamro G&G auto Pvt. Ltd.',
  facebook: 'https://www.facebook.com/hamrogngauto',
  logoUrl: '/logo.png',
  heroUrl: 'https://images.unsplash.com/photo-1622185135505-2d795003994a?q=80&w=1470&auto=format&fit=crop'
};

/** Both outlets sit about 50 m apart on the same road in Nayabasti. Coordinates are the Google Maps pins. */
export const OUTLETS = [
  { name: 'Head office', where: 'Opposite Everest Petrol Pump', lat: 27.71136, lng: 85.36945 },
  { name: 'Branch', where: 'Hamro G&G Auto Enterprise', lat: 27.71098, lng: 85.36849 },
];

export const BRANDS = [
  'Honda', 'Yamaha', 'Suzuki', 'TVS', 'Bajaj', 'Royal Enfield', 'KTM', 'Hero', 'Vespa', 'Aprilia'
];

export const VEHICLE_TYPES = [
  { label: 'All', value: 'all' },
  { label: 'Bikes', value: 'bike' },
  { label: 'Scooters', value: 'scooter' }
];
