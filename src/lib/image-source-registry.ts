export type SourceCategoryKey =
  | 'all'
  | 'photography'
  | 'entertainment'
  | 'news'
  | 'wallpapers'
  | 'design'
  | 'art'
  | 'science'
  | 'sports'

export interface ImageSourceSite {
  name: string
  domain: string
  category: Exclude<SourceCategoryKey, 'all'>
}

export const SOURCE_CATEGORY_LABELS: Record<SourceCategoryKey, string> = {
  all: 'All Active Sources',
  photography: 'Photography & Stock',
  entertainment: 'Entertainment & Celebrity',
  news: 'News & Editorial',
  wallpapers: 'Wallpapers & 4K',
  design: 'Design & Architecture',
  art: 'Art & Museums',
  science: 'Science & Tech',
  sports: 'Sports & Auto',
}

/** 108 curated public image-hosting websites grouped by domain category. */
export const IMAGE_SOURCE_REGISTRY: readonly ImageSourceSite[] = [
  // Photography & Stock (20)
  { name: 'Unsplash', domain: 'unsplash.com', category: 'photography' },
  { name: 'Pexels', domain: 'pexels.com', category: 'photography' },
  { name: 'Pixabay', domain: 'pixabay.com', category: 'photography' },
  { name: 'Flickr', domain: 'flickr.com', category: 'photography' },
  { name: '500px', domain: '500px.com', category: 'photography' },
  { name: 'Wikimedia Commons', domain: 'commons.wikimedia.org', category: 'photography' },
  { name: 'Openverse', domain: 'openverse.org', category: 'photography' },
  { name: 'Burst by Shopify', domain: 'burst.shopify.com', category: 'photography' },
  { name: 'StockSnap', domain: 'stocksnap.io', category: 'photography' },
  { name: 'Kaboompics', domain: 'kaboompics.com', category: 'photography' },
  { name: 'Rawpixel', domain: 'rawpixel.com', category: 'photography' },
  { name: 'Freepik', domain: 'freepik.com', category: 'photography' },
  { name: 'Pxfuel', domain: 'pxfuel.com', category: 'photography' },
  { name: 'PxHere', domain: 'pxhere.com', category: 'photography' },
  { name: 'Pikist', domain: 'pikist.com', category: 'photography' },
  { name: 'PublicDomainPictures', domain: 'publicdomainpictures.net', category: 'photography' },
  { name: 'Picjumbo', domain: 'picjumbo.com', category: 'photography' },
  { name: 'Foodiesfeed', domain: 'foodiesfeed.com', category: 'photography' },
  { name: 'Life of Pix', domain: 'lifeofpix.com', category: 'photography' },
  { name: 'Reshot', domain: 'reshot.com', category: 'photography' },

  // Entertainment & Celebrity (18)
  { name: 'IMDb', domain: 'imdb.com', category: 'entertainment' },
  { name: 'Bollywood Hungama', domain: 'bollywoodhungama.com', category: 'entertainment' },
  { name: 'Pinkvilla', domain: 'pinkvilla.com', category: 'entertainment' },
  { name: 'Filmfare', domain: 'filmfare.com', category: 'entertainment' },
  { name: 'IWMBuzz', domain: 'iwmbuzz.com', category: 'entertainment' },
  { name: 'Tupaki', domain: 'tupaki.com', category: 'entertainment' },
  { name: 'WhoThat360', domain: 'whosthat360.com', category: 'entertainment' },
  { name: 'Koimoi', domain: 'koimoi.com', category: 'entertainment' },
  { name: 'MovieTalkies', domain: 'movietalkies.com', category: 'entertainment' },
  { name: 'BollywoodShaadis', domain: 'bollywoodshaadis.com', category: 'entertainment' },
  { name: 'TellyChakkar', domain: 'tellychakkar.com', category: 'entertainment' },
  { name: 'India Forums', domain: 'indiaforums.com', category: 'entertainment' },
  { name: 'Listal', domain: 'listal.com', category: 'entertainment' },
  { name: 'Variety', domain: 'variety.com', category: 'entertainment' },
  { name: 'Hollywood Reporter', domain: 'hollywoodreporter.com', category: 'entertainment' },
  { name: 'Rolling Stone', domain: 'rollingstone.com', category: 'entertainment' },
  { name: 'Vogue India', domain: 'vogue.in', category: 'entertainment' },
  { name: 'GQ India', domain: 'gqindia.com', category: 'entertainment' },

  // News & Editorial (16)
  { name: 'Times of India', domain: 'timesofindia.indiatimes.com', category: 'news' },
  { name: 'Hindustan Times', domain: 'hindustantimes.com', category: 'news' },
  { name: 'NDTV', domain: 'ndtv.com', category: 'news' },
  { name: 'Indian Express', domain: 'indianexpress.com', category: 'news' },
  { name: 'India Today', domain: 'indiatoday.in', category: 'news' },
  { name: 'News18', domain: 'news18.com', category: 'news' },
  { name: 'DNA India', domain: 'dnaindia.com', category: 'news' },
  { name: 'Reuters', domain: 'reuters.com', category: 'news' },
  { name: 'AP News', domain: 'apnews.com', category: 'news' },
  { name: 'BBC', domain: 'bbc.com', category: 'news' },
  { name: 'The Guardian', domain: 'theguardian.com', category: 'news' },
  { name: 'CNN', domain: 'cnn.com', category: 'news' },
  { name: 'Forbes', domain: 'forbes.com', category: 'news' },
  { name: 'National Geographic', domain: 'nationalgeographic.com', category: 'news' },
  { name: 'Time', domain: 'time.com', category: 'news' },
  { name: 'Al Jazeera', domain: 'aljazeera.com', category: 'news' },

  // Wallpapers & 4K (14)
  { name: 'Wallhaven', domain: 'wallhaven.cc', category: 'wallpapers' },
  { name: 'WallpaperCave', domain: 'wallpapercave.com', category: 'wallpapers' },
  { name: 'WallpaperAccess', domain: 'wallpaperaccess.com', category: 'wallpapers' },
  { name: 'WallpaperFlare', domain: 'wallpaperflare.com', category: 'wallpapers' },
  { name: 'Peakpx', domain: 'peakpx.com', category: 'wallpapers' },
  { name: 'Alpha Coders', domain: 'wall.alphacoders.com', category: 'wallpapers' },
  { name: 'HDWallpapers', domain: 'hdwallpapers.in', category: 'wallpapers' },
  { name: '4KWallpapers', domain: '4kwallpapers.com', category: 'wallpapers' },
  { name: 'Wallpapers.com', domain: 'wallpapers.com', category: 'wallpapers' },
  { name: 'WallpaperSafari', domain: 'wallpapersafari.com', category: 'wallpapers' },
  { name: 'GetWallpapers', domain: 'getwallpapers.com', category: 'wallpapers' },
  { name: 'WallpaperBetter', domain: 'wallpaperbetter.com', category: 'wallpapers' },
  { name: 'UHDpaper', domain: 'uhdpaper.com', category: 'wallpapers' },
  { name: 'WallpaperMob', domain: 'wallpapermob.com', category: 'wallpapers' },

  // Design & Architecture (12)
  { name: 'Pinterest', domain: 'pinterest.com', category: 'design' },
  { name: 'Behance', domain: 'behance.net', category: 'design' },
  { name: 'Dribbble', domain: 'dribbble.com', category: 'design' },
  { name: 'ArchDaily', domain: 'archdaily.com', category: 'design' },
  { name: 'Dezeen', domain: 'dezeen.com', category: 'design' },
  { name: 'Designboom', domain: 'designboom.com', category: 'design' },
  { name: 'Architectural Digest', domain: 'architecturaldigest.com', category: 'design' },
  { name: 'Awwwards', domain: 'awwwards.com', category: 'design' },
  { name: 'Yanko Design', domain: 'yankodesign.com', category: 'design' },
  { name: 'Colossal', domain: 'thisiscolossal.com', category: 'design' },
  { name: 'Wallpaper Magazine', domain: 'wallpaper.com', category: 'design' },
  { name: 'Hypebeast', domain: 'hypebeast.com', category: 'design' },

  // Art & Museums (10)
  { name: 'ArtStation', domain: 'artstation.com', category: 'art' },
  { name: 'DeviantArt', domain: 'deviantart.com', category: 'art' },
  { name: 'The Met Museum', domain: 'metmuseum.org', category: 'art' },
  { name: 'Art Institute of Chicago', domain: 'artic.edu', category: 'art' },
  { name: 'Rijksmuseum', domain: 'rijksmuseum.nl', category: 'art' },
  { name: 'Smithsonian Open Access', domain: 'si.edu', category: 'art' },
  { name: 'Europeana', domain: 'europeana.eu', category: 'art' },
  { name: 'WikiArt', domain: 'wikiart.org', category: 'art' },
  { name: 'Saatchi Art', domain: 'saatchiart.com', category: 'art' },
  { name: 'Artsy', domain: 'artsy.net', category: 'art' },

  // Science & Tech (10)
  { name: 'NASA Images', domain: 'images.nasa.gov', category: 'science' },
  { name: 'ESA Space', domain: 'esa.int', category: 'science' },
  { name: 'HubbleSite', domain: 'hubblesite.org', category: 'science' },
  { name: 'Space.com', domain: 'space.com', category: 'science' },
  { name: 'The Verge', domain: 'theverge.com', category: 'science' },
  { name: 'TechCrunch', domain: 'techcrunch.com', category: 'science' },
  { name: 'Wired', domain: 'wired.com', category: 'science' },
  { name: 'GSMArena', domain: 'gsmarena.com', category: 'science' },
  { name: 'Engadget', domain: 'engadget.com', category: 'science' },
  { name: 'Ars Technica', domain: 'arstechnica.com', category: 'science' },

  // Sports & Auto (8)
  { name: 'ESPN', domain: 'espn.com', category: 'sports' },
  { name: 'Cricbuzz', domain: 'cricbuzz.com', category: 'sports' },
  { name: 'ESPNcricinfo', domain: 'espncricinfo.com', category: 'sports' },
  { name: 'Formula 1', domain: 'formula1.com', category: 'sports' },
  { name: 'MotorTrend', domain: 'motortrend.com', category: 'sports' },
  { name: 'Car and Driver', domain: 'caranddriver.com', category: 'sports' },
  { name: 'Top Gear', domain: 'topgear.com', category: 'sports' },
  { name: 'Autocar India', domain: 'autocarindia.com', category: 'sports' },
] as const

export function buildCategorySiteFilter(category: SourceCategoryKey, sliceIndex = 0): string {
  if (category === 'all') return ''
  const domains = IMAGE_SOURCE_REGISTRY.filter((s) => s.category === category).map((s) => s.domain)
  const chunkSize = 6
  const start = (sliceIndex * chunkSize) % domains.length
  const selected = domains.slice(start, start + chunkSize)
  if (!selected.length) return ''
  return `(${selected.map((d) => `site:${d}`).join(' OR ')})`
}
