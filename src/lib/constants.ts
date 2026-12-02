
import { TENANT } from './tenant';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || TENANT.siteUrl).replace(/\/$/, '');

export const GOOGLE_PLACE_ID = TENANT.googlePlaceId;

/** The showroom's Google review page (same link the Offers backend hands out as `review_url`). */
export const GOOGLE_REVIEW_URL = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;

/** The showroom's Google Business Profile on Maps (reviews, photos, directions), built from the same place id. */
export const GOOGLE_PROFILE_URL =
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(TENANT.displayName)}&query_place_id=${GOOGLE_PLACE_ID}`;

export const CONTACT_INFO = {
  phone: TENANT.phone,
  whatsapp: TENANT.whatsapp, // wa.me wants the country code; without +977 it dials a wrong number
  email: TENANT.email,
  address: TENANT.address,
  addressLocality: TENANT.addressLocality,
  region: TENANT.region,
  country: TENANT.country,
  geo: TENANT.geo, // showroom pin on Google Maps
  mapsLink: TENANT.mapsLink,
  businessName: TENANT.businessName,
  /** The registered company name (as on the registration certificate): shown wherever the legal owner is named. */
  legalName: TENANT.legalName,
  facebook: TENANT.facebook,
  logoUrl: TENANT.logoUrl,
  heroUrl: TENANT.heroUrl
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
