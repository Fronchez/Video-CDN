import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const LIST_FIELDS = [
  ['countriesJson', 'country'],
  ['genresJson', 'genre'],
  ['actorsJson', 'generic'],
  ['directorsJson', 'generic'],
  ['writersJson', 'generic'],
  ['studiosJson', 'generic'],
  ['producersJson', 'generic'],
  ['operatorsJson', 'generic'],
  ['composersJson', 'generic'],
  ['artistsJson', 'generic'],
  ['editorsJson', 'generic'],
];

function hasCyrillic(value) {
  return /[а-яё]/i.test(value);
}

function normalizeWhitespace(value) {
  return String(value ?? '')
    .replace(/\t+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTitleCase(value) {
  return normalizeWhitespace(value)
    .split(' ')
    .filter(Boolean)
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part))
    .join(' ');
}

function isPlaceholderListValue(value) {
  const normalized = normalizeWhitespace(value).toLowerCase();
  return ['n/a', 'na', 'none', 'unknown', 'not available', 'не указано', 'неизвестно', '-', '—'].includes(normalized);
}

function transliterateCyrillicToLatin(value) {
  const digraphMap = [
    ['дж', 'j'],
    ['дз', 'z'],
    ['кс', 'x'],
  ];
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
    х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };

  let normalized = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  for (const [from, to] of digraphMap) {
    normalized = normalized.replaceAll(from, to);
  }

  return normalized
    .split('')
    .map((char) => map[char] ?? char)
    .join('');
}

function buildPersonPhoneticKey(value) {
  const latin = transliterateCyrillicToLatin(normalizeWhitespace(value))
    .toLowerCase()
    .replace(/joseph/g, 'josef')
    .replace(/jozef/g, 'josef')
    .replace(/ryou/g, 'ryo')
    .replace(/ryuu/g, 'ryu')
    .replace(/you/g, 'yo')
    .replace(/yuu/g, 'yu')
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/syu/g, 'shu')
    .replace(/syo/g, 'sho')
    .replace(/sya/g, 'sha')
    .replace(/tyu/g, 'chu')
    .replace(/tyo/g, 'cho')
    .replace(/tya/g, 'cha')
    .replace(/dzh/g, 'j')
    .replace(/dzu/g, 'zu')
    .replace(/dji/g, 'ji')
    .replace(/dzya/g, 'ja')
    .replace(/dzyu/g, 'ju')
    .replace(/dzyo/g, 'jo')
    .replace(/shi/g, 'si')
    .replace(/chi/g, 'ti')
    .replace(/tsu/g, 'tu')
    .replace(/ji/g, 'zi')
    .replace(/j/g, 'i')
    .replace(/w/g, 'v')
    .replace(/x/g, 'ks')
    .replace(/ph/g, 'f')
    .replace(/z/g, 's')
    .replace(/kh/g, 'h')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/hh+/g, 'h')
    .replace(/ii+/g, 'i')
    .replace(/tt+/g, 't')
    .replace(/vv+/g, 'v');

  const tokens = latin
    .split(/[\s-]+/g)
    .map((token) =>
      token
        .replace(/sch/g, 's')
        .replace(/sh/g, 's')
        .replace(/sy/g, 's')
        .replace(/shi/g, 's')
        .replace(/ch/g, 't')
        .replace(/chi/g, 't')
        .replace(/ti/g, 't')
        .replace(/ts/g, 't')
        .replace(/tz/g, 't')
        .replace(/tu/g, 't')
        .replace(/kh/g, 'k')
        .replace(/ph/g, 'f')
        .replace(/qu/g, 'k')
        .replace(/q/g, 'k')
        .replace(/ng/g, 'n')
        .replace(/w/g, 'v')
        .replace(/y/g, '')
        .replace(/h/g, '')
        .replace(/[aeiou]/g, '')
        .replace(/[^a-z0-9]/g, ''),
    )
    .filter(Boolean)
    .sort();

  return tokens.join('|') || latin;
}

function normalizeGenreValue(value) {
  const cleaned = normalizeWhitespace(value);
  const key = cleaned.toLowerCase();
  const map = {
    action: 'Экшен',
    экшен: 'Экшен',
    fantasy: 'Фэнтези',
    фэнтези: 'Фэнтези',
    adventure: 'Приключения',
    приключения: 'Приключения',
    comedy: 'Комедия',
    комедия: 'Комедия',
    drama: 'Драма',
    драма: 'Драма',
    romance: 'Романтика',
    romantic: 'Романтика',
    романтика: 'Романтика',
    'sci-fi': 'Научная фантастика',
    scifi: 'Научная фантастика',
    'science fiction': 'Научная фантастика',
    'научная фантастика': 'Научная фантастика',
    thriller: 'Триллер',
    триллер: 'Триллер',
    horror: 'Ужасы',
    ужасы: 'Ужасы',
    mystery: 'Мистика',
    мистика: 'Мистика',
    crime: 'Криминал',
    криминал: 'Криминал',
    detective: 'Детектив',
    детектив: 'Детектив',
    animation: 'Анимация',
    анимация: 'Анимация',
    anime: 'Аниме',
    аниме: 'Аниме',
  };
  return map[key] ?? (hasCyrillic(cleaned) ? toTitleCase(cleaned) : cleaned);
}

function normalizeCountryValue(value) {
  const cleaned = normalizeWhitespace(value);
  const key = cleaned.toLowerCase();
  const map = {
    japan: 'Япония',
    япония: 'Япония',
    usa: 'США',
    'united states': 'США',
    'united states of america': 'США',
    сша: 'США',
    america: 'США',
    uk: 'Великобритания',
    'united kingdom': 'Великобритания',
    великобритания: 'Великобритания',
    england: 'Великобритания',
    russia: 'Россия',
    россия: 'Россия',
    china: 'Китай',
    китай: 'Китай',
    'south korea': 'Южная Корея',
    korea: 'Южная Корея',
    'republic of korea': 'Южная Корея',
    'южная корея': 'Южная Корея',
  };
  return map[key] ?? (hasCyrillic(cleaned) ? toTitleCase(cleaned) : cleaned);
}

function normalizeGenericValue(value) {
  return normalizeWhitespace(value);
}

function buildListKey(value, kind) {
  if (kind === 'generic') {
    return buildPersonPhoneticKey(value);
  }

  const normalized = kind === 'genre' ? normalizeGenreValue(value) : normalizeCountryValue(value);
  return normalized.toLowerCase().replace(/['\"`’]/g, '').replace(/\s+/g, ' ').trim();
}

function choosePreferred(current, next, kind) {
  const normalize = kind === 'genre' ? normalizeGenreValue : kind === 'country' ? normalizeCountryValue : normalizeGenericValue;
  const currentValue = normalize(current);
  const nextValue = normalize(next);

  if (hasCyrillic(nextValue) && !hasCyrillic(currentValue)) return nextValue;
  if (!hasCyrillic(nextValue) && hasCyrillic(currentValue)) return currentValue;
  if (nextValue.length > currentValue.length) return nextValue;
  return currentValue;
}

function unique(values, kind = 'generic') {
  const resolved = new Map();
  for (const raw of Array.isArray(values) ? values : []) {
    if (typeof raw !== 'string') continue;
    if (!normalizeWhitespace(raw) || isPlaceholderListValue(raw)) continue;
    const key = buildListKey(raw, kind);
    if (!key) continue;
    const current = resolved.get(key);
    const normalized = kind === 'genre' ? normalizeGenreValue(raw) : kind === 'country' ? normalizeCountryValue(raw) : normalizeGenericValue(raw);
    if (!current) {
      resolved.set(key, normalized);
      continue;
    }
    resolved.set(key, choosePreferred(current, raw, kind));
  }
  return Array.from(resolved.values());
}

async function main() {
  const videos = await prisma.video.findMany({
    select: {
      id: true,
      title: true,
      countriesJson: true,
      genresJson: true,
      actorsJson: true,
      directorsJson: true,
      writersJson: true,
      studiosJson: true,
      producersJson: true,
      operatorsJson: true,
      composersJson: true,
      artistsJson: true,
      editorsJson: true,
    },
  });

  let updated = 0;
  for (const video of videos) {
    const data = {};
    let changed = false;

    for (const [field, kind] of LIST_FIELDS) {
      const current = Array.isArray(video[field]) ? video[field] : [];
      const normalized = unique(current, kind);
      if (JSON.stringify(current) !== JSON.stringify(normalized)) {
        data[field] = normalized.length ? normalized : null;
        changed = true;
      }
    }

    if (!changed) continue;

    await prisma.video.update({
      where: { id: video.id },
      data,
    });
    updated += 1;
    console.log(`normalized: ${video.title} (${video.id})`);
  }

  console.log(`done: ${updated} videos updated`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
