import type { Lang } from "./i18n";

export type FaqStepKind = "market" | "login" | "payout" | "buy" | "escrow" | "community" | "pqm" | "donate";

export type FaqCopy = {
  title: string;
  intro: string;
  guides: string;
  questions: string;
  steps: Array<{ kind: FaqStepKind; title: string; body: string; points: string[] }>;
  flows: string[][];
  tiers: Array<{ name: string; min: string }>;
  splitSeller: string;
  splitFee: string;
  splitDev: string;
  splitOwner: string;
  splitExample: string;
  mock: {
    login: string;
    wallet: string;
    addresses: string;
    region: string;
    city: string;
    checkout: string;
    bey: string;
    cashu: string;
    solana: string;
    lock: string;
    handover: string;
    release: string;
    dispute: string;
    listing: string;
    price: string;
    preview: string;
    community: string;
    members: string;
    comingSoon: string;
    hold: string;
  };
  faqs: Array<{ q: string; a: string }>;
};

const tiers = [
  { name: "Quantum Founder", min: "100 000+ PQM" },
  { name: "Council", min: "500 000+ PQM" },
  { name: "Sovereign", min: "1 000 000+ PQM" },
];

export const FAQ_COPY: Record<Lang, FaqCopy> = {
  de: {
    title: "FAQ — Wie es funktioniert",
    intro: "Physische Waren, Region und Stadt, Telegram-Login, zwei Auszahlungsfelder, Bey Wallet, Cashu, Live-Solana-Escrow, Stadt-Communities, PQM und Projektunterstützung.",
    guides: "Schritt-für-Schritt-Anleitungen",
    questions: "Häufige Fragen",
    steps: [
      { kind: "market", title: "So funktioniert der Markt", body: "Es gibt nur physische Produkte und keine Produktkategorien. Der Markt ist weltweit nach Region und Stadt geordnet.", points: ["Nur physische Waren", "Keine Kategorien", "Region und Stadt weltweit"] },
      { kind: "login", title: "Telegram-Login", body: "Ein Konto entsteht nur nach geprüftem Telegram-Login. Die Solana-Wallet wird automatisch angelegt.", points: ["Mini App, Login-Widget oder Bot-Link", "Automatische Solana-Wallet", "Öffentliches Stöbern bleibt offen"] },
      { kind: "payout", title: "Zwei Auszahlungsfelder", body: "Im Profil sind Ecash / Bey Wallet und Lightning (@npub.cash) Pflicht, bevor Sie verkaufen.", points: ["name@bey.cash oder npub1…", "npub1…@npub.cash", "Beide Felder müssen ausgefüllt sein"] },
      { kind: "buy", title: "Kaufen und bezahlen", body: "Wählen Sie Region und Stadt, öffnen Sie ein Angebot und zahlen Sie mit Bey Wallet, Cashu oder Solana.", points: ["Beträge in Sats sowie EUR, USD und PLN", "Bey Wallet und Cashu manuell", "Solana Pay mit Referenz und Memo"] },
      { kind: "escrow", title: "Live Solana Escrow", body: "Die Einzahlung geht an die öffentliche Escrow-Adresse. Nach der Übergabe gehen 88 % an den Verkäufer, 10 % Gebühr und 2 % Entwicklung an den Inhaber. Bei Streit kann der Admin erstatten.", points: ["Finanzierung → Übergabe → Freigabe", "88 % / 10 % / 2 %", "Rückerstattung bei Streit"] },
      { kind: "community", title: "Stadt-Verkaufscommunities", body: "Gründen Sie eine lokale Gruppe und veröffentlichen Sie Angebote in Ihrer Stadt.", points: ["Name, Stadt und Region", "Telegram-Link nur als https://t.me/…", "Lokale Beiträge"] },
      { kind: "pqm", title: "PQM-Token und Rangliste", body: "Der PQM-Token auf Solana folgt in Kürze. Ab 100.000 PQM erscheint ein Halter auf der öffentlichen Rangliste.", points: ["100k+ Quantum Founder", "500k+ Council", "1M+ Sovereign"] },
      { kind: "donate", title: "Projekt unterstützen", body: "Unterstützung geht an admin@bey.cash oder an die Lightning-Adresse npub…@npub.cash. Empfangs-Mint: 21mint.me.", points: ["Ecash / Bey Wallet", "Lightning @npub.cash", "Mint 21mint.me"] },
    ],
    flows: [
      ["Region", "Stadt", "Angebot"],
      ["Telegram", "Wallet", "Profil"],
      ["Bey Wallet", "Lightning", "Speichern"],
      ["Region und Stadt", "Kasse", "Zahlung"],
      ["Finanzierung", "Übergabe", "Freigabe 88/10/2"],
      ["Gruppe", "Einladungen", "Angebote"],
      ["100k+", "500k+", "1M+"],
      ["Ecash", "Lightning", "Mint"],
    ],
    tiers,
    splitSeller: "88% Verkäufer",
    splitFee: "10% Plattformgebühr",
    splitDev: "2% Marketplace-Entwicklung",
    splitOwner: "Inhaber gesamt 12%",
    splitExample: "Beispiel für 10.000 sats",
    mock: {
      login: "Mit Telegram anmelden", wallet: "Solana-Wallet", addresses: "Meine Zahlungsadressen", region: "Region", city: "Stadt", checkout: "Kasse", bey: "Bey Wallet QR", cashu: "Cashu-Token", solana: "Solana Pay / Phantom", lock: "Escrow gesperrt", handover: "Physische Übergabe", release: "Freigabe", dispute: "Streit", listing: "Neues physisches Angebot", price: "15 000 sats", preview: "6.37 EUR · 6.82 USD · 28.24 PLN", community: "Stadt-Community", members: "Mitglieder", comingSoon: "PQM auf Solana folgt bald", hold: "100.000+ PQM halten",
    },
    faqs: [
      { q: "Warum nur physische Waren?", a: "Der Markt verkauft nur physische Produkte. Es gibt keine Kategorien, nur Region und Stadt." },
      { q: "Wie melde ich mich an?", a: "Nur über Telegram. Danach entstehen Konto und Solana-Wallet automatisch." },
      { q: "Welche Zahlungsfelder sind Pflicht?", a: "Ecash / Bey Wallet und Lightning (@npub.cash). Beide müssen ausgefüllt sein." },
      { q: "Wie läuft das Live-Escrow?", a: "Solana-Zahlungen gehen an die öffentliche Escrow-Adresse. Nach der Übergabe teilt der Server 88 % an den Verkäufer, 10 % Gebühr und 2 % Entwicklung. Bei Streit kann erstattet werden." },
      { q: "Wie hoch ist die Gebühr?", a: "Der Verkäufer erhält 88 %. Der Inhaber erhält 10 % Gebühr und 2 % Entwicklung, zusammen 12 %." },
      { q: "Wie unterstützt man das Projekt?", a: "Über Unterstützen im Kopf- und Fußbereich, per Ecash an admin@bey.cash oder Lightning an npub…@npub.cash." },
    ],
  },
  pl: {
    title: "Co i jak działa",
    intro: "Produkty fizyczne, region i miasto, logowanie Telegram, dwa pola wypłaty, Bey Wallet, Cashu, escrow Solana na żywo, społeczności miasta, PQM i wsparcie projektu.",
    guides: "Instrukcje krok po kroku",
    questions: "Najczęstsze pytania",
    steps: [
      { kind: "market", title: "Jak działa rynek", body: "Są tylko produkty fizyczne i zero kategorii. Rynek jest ułożony według regionu i miasta na całym świecie.", points: ["Tylko rzeczy fizyczne", "Zero kategorii", "Region i miasto na całym świecie"] },
      { kind: "login", title: "Logowanie Telegram", body: "Konto powstaje dopiero po sprawdzonym logowaniu Telegram. Portfel Solana tworzy się automatycznie.", points: ["Mini App, widżet albo link bota", "Automatyczny portfel Solana", "Przeglądanie bez konta zostaje otwarte"] },
      { kind: "payout", title: "Dwa pola wypłaty", body: "W profilu Ecash / Bey Wallet oraz Lightning (@npub.cash) są wymagane przed sprzedażą.", points: ["name@bey.cash albo npub1…", "npub1…@npub.cash", "Oba pola muszą być uzupełnione"] },
      { kind: "buy", title: "Zakup i płatność", body: "Wybierz region i miasto, otwórz ofertę i zapłać Bey Wallet, Cashu albo Solaną.", points: ["Kwoty w sats oraz EUR, USD i PLN", "Bey Wallet i Cashu ręcznie", "Solana Pay z referencją i memo"] },
      { kind: "escrow", title: "Escrow Solana na żywo", body: "Wpłata trafia na publiczny adres escrow. Po odbiorze 88% idzie do sprzedawcy, 10% prowizji i 2% rozwoju do właściciela. Przy sporze administrator może zwrócić środki.", points: ["Wpłata → przekazanie → zwolnienie", "88% / 10% / 2%", "Zwrot przy sporze"] },
      { kind: "community", title: "Społeczności sprzedaży", body: "Załóż lokalną grupę i publikuj oferty w swoim mieście.", points: ["Nazwa, miasto i region", "Link Telegram tylko jako https://t.me/…", "Lokalne ogłoszenia"] },
      { kind: "pqm", title: "Token PQM i ranking", body: "Token PQM na Solanie pojawi się wkrótce. Od 100 000 PQM posiadacz trafia na publiczny ranking.", points: ["100k+ Quantum Founder", "500k+ Council", "1M+ Sovereign"] },
      { kind: "donate", title: "Wesprzyj projekt", body: "Wsparcie trafia na admin@bey.cash albo Lightning npub…@npub.cash. Mint odbiorczy: 21mint.me.", points: ["Ecash / Bey Wallet", "Lightning @npub.cash", "Mint 21mint.me"] },
    ],
    flows: [
      ["Region", "Miasto", "Oferta"],
      ["Telegram", "Portfel", "Profil"],
      ["Bey Wallet", "Lightning", "Zapis"],
      ["Region i miasto", "Kasa", "Płatność"],
      ["Wpłata", "Przekazanie", "Zwolnienie 88/10/2"],
      ["Grupa", "Zaproszenia", "Ogłoszenia"],
      ["100k+", "500k+", "1M+"],
      ["Ecash", "Lightning", "Mint"],
    ],
    tiers,
    splitSeller: "88% sprzedawca",
    splitFee: "10% prowizja platformy",
    splitDev: "2% rozwój Marketplace",
    splitOwner: "Razem dla właściciela 12%",
    splitExample: "Przykład dla 10 000 sats",
    mock: {
      login: "Zaloguj przez Telegram", wallet: "Portfel Solana", addresses: "Moje adresy płatności", region: "Region", city: "Miasto", checkout: "Kasa", bey: "Bey Wallet QR", cashu: "Cashu token", solana: "Solana Pay / Phantom", lock: "Escrow zablokowane", handover: "Przekazanie fizyczne", release: "Zwolnienie", dispute: "Spór", listing: "Nowa oferta fizyczna", price: "15 000 sats", preview: "6.37 EUR · 6.82 USD · 28.24 PLN", community: "Społeczność miasta", members: "Członkowie", comingSoon: "PQM na Solanie wkrótce", hold: "Trzymaj 100 000+ PQM",
    },
    faqs: [
      { q: "Dlaczego tylko produkty fizyczne?", a: "Rynek sprzedaje tylko rzeczy fizyczne. Nie ma kategorii, liczy się region i miasto." },
      { q: "Jak się zalogować?", a: "Tylko przez Telegram. Potem konto i portfel Solana powstają automatycznie." },
      { q: "Które pola płatności są wymagane?", a: "Ecash / Bey Wallet oraz Lightning (@npub.cash). Oba muszą być uzupełnione." },
      { q: "Jak działa escrow na żywo?", a: "Płatność Solana trafia na publiczny adres escrow. Po odbiorze serwer dzieli 88% sprzedawcy, 10% prowizji i 2% rozwoju. Przy sporze możliwy jest zwrot." },
      { q: "Ile wynosi opłata?", a: "Sprzedawca dostaje 88%. Właściciel otrzymuje 10% prowizji i 2% rozwoju, razem 12%." },
      { q: "Jak wesprzeć projekt?", a: "Przez Wsparcie w nagłówku i stopce: Ecash na admin@bey.cash albo Lightning na npub…@npub.cash." },
    ],
  },
  en: {
    title: "FAQ — How it works",
    intro: "Physical products, region and city, Telegram login, two payout fields, Bey Wallet, Cashu, live Solana escrow, city communities, PQM, and project support.",
    guides: "Step-by-step guides",
    questions: "Common questions",
    steps: [
      { kind: "market", title: "How the market works", body: "Only physical products are listed, with zero product categories. The market is organized worldwide by region and city.", points: ["Physical goods only", "Zero categories", "Worldwide region and city"] },
      { kind: "login", title: "Telegram login", body: "An account is created only after a verified Telegram login. The Solana wallet is created automatically.", points: ["Mini App, login widget, or bot link", "Automatic Solana wallet", "Public browsing stays open"] },
      { kind: "payout", title: "Two payout fields", body: "Profile requires Ecash / Bey Wallet and Lightning (@npub.cash) before you can sell.", points: ["name@bey.cash or npub1…", "npub1…@npub.cash", "Both fields must be filled"] },
      { kind: "buy", title: "Buying and paying", body: "Pick a region and city, open a listing, and pay with Bey Wallet, Cashu, or Solana.", points: ["Amounts in sats plus EUR, USD, and PLN", "Bey Wallet and Cashu are manual", "Solana Pay uses a reference and memo"] },
      { kind: "escrow", title: "Live Solana escrow", body: "The deposit goes to the public escrow address. After handover, 88% goes to the seller, with a 10% fee and 2% development share to the owner. On a dispute, an admin can refund.", points: ["Funding → handover → release", "88% / 10% / 2%", "Refund on dispute"] },
      { kind: "community", title: "City sales communities", body: "Create a local group and publish listings for your city.", points: ["Name, city, and region", "Telegram link only as https://t.me/…", "Local posts"] },
      { kind: "pqm", title: "PQM token and leaderboard", body: "The PQM token on Solana is coming soon. Holders with 100,000 PQM appear on the public leaderboard.", points: ["100k+ Quantum Founder", "500k+ Council", "1M+ Sovereign"] },
      { kind: "donate", title: "Support Project", body: "Project support goes to admin@bey.cash or the Lightning address npub…@npub.cash. Receiving mint: 21mint.me.", points: ["Ecash / Bey Wallet", "Lightning @npub.cash", "Mint 21mint.me"] },
    ],
    flows: [
      ["Region", "City", "Listing"],
      ["Telegram", "Wallet", "Profile"],
      ["Bey Wallet", "Lightning", "Save"],
      ["Region and city", "Checkout", "Payment"],
      ["Funding", "Handover", "Release 88/10/2"],
      ["Group", "Invites", "Posts"],
      ["100k+", "500k+", "1M+"],
      ["Ecash", "Lightning", "Mint"],
    ],
    tiers,
    splitSeller: "88% seller",
    splitFee: "10% platform fee",
    splitDev: "2% Marketplace development",
    splitOwner: "Owner total 12%",
    splitExample: "Example for 10,000 sats",
    mock: {
      login: "Sign in with Telegram", wallet: "Solana wallet", addresses: "My payment addresses", region: "Region", city: "City", checkout: "Checkout", bey: "Bey Wallet QR", cashu: "Cashu token", solana: "Solana Pay / Phantom", lock: "Escrow locked", handover: "Physical handover", release: "Release", dispute: "Dispute", listing: "New physical listing", price: "15 000 sats", preview: "6.37 EUR · 6.82 USD · 28.24 PLN", community: "City community", members: "Members", comingSoon: "PQM on Solana coming soon", hold: "Hold 100,000+ PQM",
    },
    faqs: [
      { q: "Why only physical products?", a: "The market sells physical goods only. There are no categories, only region and city." },
      { q: "How do I sign in?", a: "Only with Telegram. The account and Solana wallet are then created automatically." },
      { q: "Which payment fields are required?", a: "Ecash / Bey Wallet and Lightning (@npub.cash). Both must be filled in." },
      { q: "How does live escrow work?", a: "A Solana payment goes to the public escrow address. After handover the server splits 88% to the seller, 10% fee, and 2% development. A dispute can be refunded." },
      { q: "What is the fee?", a: "The seller receives 88%. The owner receives a 10% fee and 2% development, 12% in total." },
      { q: "How does project support work?", a: "Use Support in the header or footer: Ecash to admin@bey.cash or Lightning to npub…@npub.cash." },
    ],
  },
  ru: {
    title: "FAQ — Как это работает",
    intro: "Физические товары, регион и город, вход через Telegram, два поля выплаты, Bey Wallet, Cashu, живое эскроу Solana, городские сообщества, PQM и поддержка проекта.",
    guides: "Пошаговые инструкции",
    questions: "Частые вопросы",
    steps: [
      { kind: "market", title: "Как работает рынок", body: "Продаются только физические товары, категорий нет. Рынок устроен по региону и городу по всему миру.", points: ["Только физические товары", "Без категорий", "Регион и город по всему миру"] },
      { kind: "login", title: "Вход через Telegram", body: "Аккаунт создаётся только после проверенного входа Telegram. Кошелёк Solana создаётся автоматически.", points: ["Mini App, виджет или ссылка бота", "Автоматический кошелёк Solana", "Просмотр без входа остаётся открытым"] },
      { kind: "payout", title: "Два поля выплаты", body: "В профиле обязательны Ecash / Bey Wallet и Lightning (@npub.cash) до продажи.", points: ["name@bey.cash или npub1…", "npub1…@npub.cash", "Оба поля должны быть заполнены"] },
      { kind: "buy", title: "Покупка и оплата", body: "Выберите регион и город, откройте объявление и оплатите Bey Wallet, Cashu или Solana.", points: ["Суммы в sats, а также EUR, USD и PLN", "Bey Wallet и Cashu вручную", "Solana Pay с ссылкой и memo"] },
      { kind: "escrow", title: "Живое эскроу Solana", body: "Платёж идёт на публичный адрес эскроу. После передачи 88% получает продавец, 10% комиссии и 2% развития — владелец. При споре администратор может вернуть средства.", points: ["Оплата → передача → освобождение", "88% / 10% / 2%", "Возврат при споре"] },
      { kind: "community", title: "Городские сообщества", body: "Создайте местную группу и публикуйте объявления своего города.", points: ["Название, город и регион", "Ссылка Telegram только https://t.me/…", "Местные записи"] },
      { kind: "pqm", title: "Токен PQM и рейтинг", body: "Токен PQM на Solana скоро появится. От 100 000 PQM держатель попадает в публичный рейтинг.", points: ["100k+ Quantum Founder", "500k+ Council", "1M+ Sovereign"] },
      { kind: "donate", title: "Поддержать проект", body: "Поддержка идёт на admin@bey.cash или Lightning npub…@npub.cash. Mint получения: 21mint.me.", points: ["Ecash / Bey Wallet", "Lightning @npub.cash", "Mint 21mint.me"] },
    ],
    flows: [
      ["Регион", "Город", "Объявление"],
      ["Telegram", "Кошелёк", "Профиль"],
      ["Bey Wallet", "Lightning", "Сохранить"],
      ["Регион и город", "Оплата", "Платёж"],
      ["Оплата", "Передача", "Освобождение 88/10/2"],
      ["Группа", "Приглашения", "Записи"],
      ["100k+", "500k+", "1M+"],
      ["Ecash", "Lightning", "Mint"],
    ],
    tiers,
    splitSeller: "88% продавцу",
    splitFee: "10% комиссия платформы",
    splitDev: "2% развитие Marketplace",
    splitOwner: "Владельцу всего 12%",
    splitExample: "Пример для 10 000 sats",
    mock: {
      login: "Войти через Telegram", wallet: "Кошелёк Solana", addresses: "Мои платёжные адреса", region: "Регион", city: "Город", checkout: "Оплата", bey: "QR Bey Wallet", cashu: "Токен Cashu", solana: "Solana Pay / Phantom", lock: "Эскроу заблокировано", handover: "Физическая передача", release: "Освобождение", dispute: "Спор", listing: "Новое физическое объявление", price: "15 000 sats", preview: "6.37 EUR · 6.82 USD · 28.24 PLN", community: "Сообщество города", members: "Участники", comingSoon: "PQM на Solana скоро", hold: "Держите 100 000+ PQM",
    },
    faqs: [
      { q: "Почему только физические товары?", a: "Рынок продаёт только физические товары. Категорий нет, важны регион и город." },
      { q: "Как войти?", a: "Только через Telegram. Затем аккаунт и кошелёк Solana создаются автоматически." },
      { q: "Какие платёжные поля обязательны?", a: "Ecash / Bey Wallet и Lightning (@npub.cash). Оба должны быть заполнены." },
      { q: "Как работает живое эскроу?", a: "Платёж Solana идёт на публичный адрес эскроу. После передачи сервер делит 88% продавцу, 10% комиссии и 2% развития. При споре возможен возврат." },
      { q: "Какая комиссия?", a: "Продавец получает 88%. Владелец получает 10% комиссии и 2% развития, всего 12%." },
      { q: "Как поддержать проект?", a: "Через Поддержку в шапке и подвале: Ecash на admin@bey.cash или Lightning на npub…@npub.cash." },
    ],
  },
  uk: {
    title: "FAQ — Як це працює",
    intro: "Фізичні товари, регіон і місто, вхід через Telegram, два поля виплати, Bey Wallet, Cashu, живе ескроу Solana, міські спільноти, PQM і підтримка проєкту.",
    guides: "Покрокові інструкції",
    questions: "Поширені питання",
    steps: [
      { kind: "market", title: "Як працює ринок", body: "Продаються лише фізичні товари, категорій немає. Ринок упорядковано за регіоном і містом у всьому світі.", points: ["Лише фізичні товари", "Без категорій", "Регіон і місто в усьому світі"] },
      { kind: "login", title: "Вхід через Telegram", body: "Обліковий запис створюється лише після перевіреного входу Telegram. Гаманець Solana створюється автоматично.", points: ["Mini App, віджет або посилання бота", "Автоматичний гаманець Solana", "Перегляд без входу лишається відкритим"] },
      { kind: "payout", title: "Два поля виплати", body: "У профілі обов’язкові Ecash / Bey Wallet і Lightning (@npub.cash) перед продажем.", points: ["name@bey.cash або npub1…", "npub1…@npub.cash", "Обидва поля мають бути заповнені"] },
      { kind: "buy", title: "Купівля та оплата", body: "Оберіть регіон і місто, відкрийте оголошення і сплатіть Bey Wallet, Cashu або Solana.", points: ["Суми в sats, а також EUR, USD і PLN", "Bey Wallet і Cashu вручну", "Solana Pay з посиланням і memo"] },
      { kind: "escrow", title: "Живе ескроу Solana", body: "Платіж іде на публічну адресу ескроу. Після передачі 88% отримує продавець, 10% комісії і 2% розвитку — власник. У спорі адміністратор може повернути кошти.", points: ["Оплата → передача → звільнення", "88% / 10% / 2%", "Повернення у спорі"] },
      { kind: "community", title: "Міські спільноти", body: "Створіть місцеву групу і публікуйте оголошення свого міста.", points: ["Назва, місто і регіон", "Посилання Telegram лише https://t.me/…", "Місцеві записи"] },
      { kind: "pqm", title: "Токен PQM і рейтинг", body: "Токен PQM на Solana з’явиться незабаром. Від 100 000 PQM власник потрапляє до публічного рейтингу.", points: ["100k+ Quantum Founder", "500k+ Council", "1M+ Sovereign"] },
      { kind: "donate", title: "Підтримати проєкт", body: "Підтримка йде на admin@bey.cash або Lightning npub…@npub.cash. Mint отримання: 21mint.me.", points: ["Ecash / Bey Wallet", "Lightning @npub.cash", "Mint 21mint.me"] },
    ],
    flows: [
      ["Регіон", "Місто", "Оголошення"],
      ["Telegram", "Гаманець", "Профіль"],
      ["Bey Wallet", "Lightning", "Зберегти"],
      ["Регіон і місто", "Каса", "Оплата"],
      ["Оплата", "Передача", "Звільнення 88/10/2"],
      ["Група", "Запрошення", "Записи"],
      ["100k+", "500k+", "1M+"],
      ["Ecash", "Lightning", "Mint"],
    ],
    tiers,
    splitSeller: "88% продавцю",
    splitFee: "10% комісія платформи",
    splitDev: "2% розвиток Marketplace",
    splitOwner: "Власнику разом 12%",
    splitExample: "Приклад для 10 000 sats",
    mock: {
      login: "Увійти через Telegram", wallet: "Гаманець Solana", addresses: "Мої платіжні адреси", region: "Регіон", city: "Місто", checkout: "Каса", bey: "QR Bey Wallet", cashu: "Токен Cashu", solana: "Solana Pay / Phantom", lock: "Ескроу заблоковано", handover: "Фізична передача", release: "Звільнення", dispute: "Спір", listing: "Нове фізичне оголошення", price: "15 000 sats", preview: "6.37 EUR · 6.82 USD · 28.24 PLN", community: "Спільнота міста", members: "Учасники", comingSoon: "PQM на Solana незабаром", hold: "Тримайте 100 000+ PQM",
    },
    faqs: [
      { q: "Чому лише фізичні товари?", a: "Ринок продає лише фізичні товари. Категорій немає, важливі регіон і місто." },
      { q: "Як увійти?", a: "Лише через Telegram. Потім обліковий запис і гаманець Solana створюються автоматично." },
      { q: "Які платіжні поля обов’язкові?", a: "Ecash / Bey Wallet і Lightning (@npub.cash). Обидва мають бути заповнені." },
      { q: "Як працює живе ескроу?", a: "Платіж Solana іде на публічну адресу ескроу. Після передачі сервер ділить 88% продавцю, 10% комісії і 2% розвитку. У спорі можливе повернення." },
      { q: "Яка комісія?", a: "Продавець отримує 88%. Власник отримує 10% комісії і 2% розвитку, разом 12%." },
      { q: "Як підтримати проєкт?", a: "Через Підтримку в шапці та підвалі: Ecash на admin@bey.cash або Lightning на npub…@npub.cash." },
    ],
  },
};
