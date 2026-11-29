/**
 * Photos in public/photos and where they came from. Every photo needs a licence that allows use
 * here. CC licences also need the credit, a licence link, and a note that we resized and cropped
 * it: the home page shows all three. To use your own photo, replace the file and the entry.
 */
export interface Photo {
  src: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl?: string;
  source: string;
}

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;
const BY4 = { license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
const BYSA4 = { license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' };
const PD = { license: 'Public domain' };

export const HERO_PHOTO: Photo = {
  src: '/photos/hero.webp',
  alt: 'The Ida Lewis Yacht Club on its rock in Newport Harbor',
  author: 'Kenneth C. Zirkel',
  source: commons('Ida_Lewis_Yacht_Club,_Newport,_Rhode_Island.jpg'),
  ...BY4,
};

/** Keyed by town slug. A town without a photo shows a plain tile. */
export const TOWN_PHOTOS: Record<string, Photo> = {
  jamestown: { src: '/photos/jamestown.webp', alt: 'The Newport Bridge over Narragansett Bay', author: 'Juliancolton', source: commons('Claiborne_Pell_Newport_Bridge_in_October_2010.JPG'), ...PD },
  'little-compton': { src: '/photos/little-compton.webp', alt: 'A bell, old gravestones, and a white church at Little Compton Commons', author: 'Kenneth C. Zirkel', source: commons('Bell,_cemetery,_and_church_at_Little_Compton_Commons,_Rhode_Island.jpg'), ...BYSA4 },
  middletown: { src: '/photos/middletown.webp', alt: 'Rocks at Purgatory Chasm looking toward Second Beach', author: 'Kenneth C. Zirkel', source: commons('Purgatory_Chasm_in_Middletown_looking_toward_Second_Beach.jpg'), ...BY4 },
  newport: { src: '/photos/newport.webp', alt: 'A schooner sailing past a dock in Newport', author: 'Giorgio Galeotti', source: commons('Judith_Point_-_Newport,_Rhode_Island,_USA_-_August_16,_2015.jpg'), ...BY4 },
  portsmouth: { src: '/photos/portsmouth.webp', alt: 'The Legion Park sign in Portsmouth behind daffodils', author: 'Kenneth C. Zirkel', source: commons('Legion_Park,_Portsmouth_Rhode_Island.jpg'), ...BY4 },
  tiverton: { src: '/photos/tiverton.webp', alt: 'Nannaquaket Pond in Tiverton', author: 'Juliancolton', source: commons('Nannaquaket_Pond,_Tiverton,_RI.JPG'), ...PD },
};
