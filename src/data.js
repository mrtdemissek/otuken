// Ötüken — static game definitions (pure data, no DOM/three)
export const RES = ['food', 'wood', 'stone', 'gold'];
export const PLAYER_COLORS = [0x2e7bff, 0xe23b3b, 0xf2c230, 0x9b4de0, 0x2fbf71, 0xff8a1f, 0x23c9d6, 0xe85fb4];

// Age-ups (owner 2026-11-15: "we skip every age and reach the last one in the first 10 minutes"): about 3.5x the old
// cost and twice the time; more building types (reqBuildings: different types, houses / walls / gates / town centres
// not counted) plus named buildings (reqTypes, finished); and a minimum stay (minStay s since the start or the last
// age-up), so the next age-up can't be clicked the moment the last one lands.
export const AGES = [
  { id: 0, name: 'Yaratılış Çağı', cost: {}, time: 0, reqBuildings: 0, unlockText: ['Köylü', 'Kargıcı', 'Ev', 'Ağıl', 'Er Otağı', 'Ambar', 'Baltacı Yurdu', 'Maden Ocağı', 'Tapınak', 'Kam Ana'] },
  { id: 1, name: 'Bozkurt Çağı', cost: { food: 1000, wood: 500 }, time: 90, reqBuildings: 3, reqTypes: ['barracks'], minStay: 240, unlockText: ['Tarla', 'Alp', 'Kemankeş', 'Akıncı', 'Atlı Okçu', 'Bozkurt', 'Kemankeş Meydanı', 'Çiftlik', 'Temirci Ocağı', 'Pazar', 'Kule', 'Sur'] },
  { id: 2, name: 'Ergenekon Çağı', cost: { food: 1800, wood: 800, gold: 1000, stone: 400 }, time: 140, reqBuildings: 5, reqTypes: ['blacksmith', 'market'], minStay: 300, unlockText: ['Serdengeçti', 'Zenberekçi', 'Sipahi', 'Tepegöz', 'Koçbaşı', 'Mancınık', 'Bilgeler Otağı', 'Ordu Kalesi', 'Demir Kazık', 'Ulu Kurgan', 'Mancınık Ocağı'] },
  { id: 3, name: 'Oğuz Kağan Çağı', cost: { food: 2500, wood: 1200, gold: 2000, stone: 1000 }, time: 180, reqBuildings: 7, reqTypes: ['university'], minStay: 360, unlockText: ['Yeniçeri', 'Tirendaz', 'Çark Yayı', 'Kapıkulu Süvarisi', 'Şahmaran', 'Kurultay', 'Hazine'] },
  { id: 4, name: 'Gök Tengri Çağı', cost: { food: 3200, wood: 1600, gold: 3500, stone: 1600 }, time: 220, reqBuildings: 9, reqTypes: ['academy', 'bank'], minStay: 360, unlockText: ['Evren', 'Gökbörü Okçusu', 'Çakır Göz', 'Büyük Mancınık', 'Ergenekon Ocağı'] },
];

function U(id, name, cls, age, cost, time, hp, atk, armor, speed, range, rof, los, pop, bonus, proj, icon, desc) {
  return { id, name, cls, age, cost, time, hp, atk, armor, speed, range, rof, los, pop, bonus, proj, icon, desc };
}
// (friends' notes 2026-12-14) Yeniçeri: a hidden weapon, strong for its price (hp 60->85, atk 18->24, armor 1->2,
// rof 3->2.6; cost kept). Bozkurt: too fast and too strong (speed 3.4->3.0, atk 5->4).
// (friends' notes 2026-12-14, "karakterler arası farklılıklar, görsel ve güçsel") each unit its own role: Serdengeçti a
// fast reckless axeman (atk up, armour down), Kargı Başı a slow pike wall, Bostancı the armoured guard, Zenberekçi
// slow heavy bolts, Tirendaz the longest bow but fragile, Gökbörü a fast skirmisher, Çakır Göz the sniper, Akıncı the
// fastest raider, Kapıkulu the slow heavy horse
export const UNITS = {
  // (2026-12-23, owner "ordulara denge getirilmeli": hp / atk / cost of most soldiers set from equal-cost duels, both
  // sides, every pair of an age: infantry with pikes beats cavalry, cavalry beats shooters, shooters beat infantry; before,
  // the bayonet infantry and the guard beat everybody and the archers lost to everybody)
  villager: U('villager', 'Köylü', 'civil', 0, { food: 40 }, 18, 25, 3, 0, 2.2, 0, 1.5, 6, 1, {}, null, '🧑‍🌾', 'Kaynak toplar, bina kurar ve onarır.'),
  // (owner 2026-12-16: "oduncu köylü, madenci köylü"; the hunter was dropped the same day) specialist workers: faster at their one job (SPEC_RATE),
  // carry more (SPEC_CARRY), cost more, do nothing else (no building, no other resource) and go to work by themselves
  // (nearest patch to the town center; a full mine sends them on to the next one). The AI keeps plain villagers.
  oduncu: U('oduncu', 'Oduncu Köylü', 'civil', 0, { food: 60, wood: 20 }, 20, 25, 3, 0, 2.2, 0, 1.5, 6, 1, {}, null, '🪓', 'Yalnız odun keser; bu işte düz köylüden çok daha hızlıdır ve fazla taşır. Çıkar çıkmaz kendi yurduna en yakın ormana kendiliğinden gider. Bina kuramaz.'),
  madenci: U('madenci', 'Madenci Köylü', 'civil', 0, { food: 60, wood: 20 }, 20, 25, 3, 0, 2.2, 0, 1.5, 6, 1, {}, null, '⛏️', 'Yalnız taş, altın ve bor kazar; bu işte düz köylüden çok daha hızlıdır ve fazla taşır. Çıkar çıkmaz kendi ocağına en yakın madene gider, maden doluysa bir sonrakine. Bina kuramaz.'),
  spearman: U('spearman', 'Kargıcı', 'infantry', 0, { food: 30, wood: 20 }, 18, 42, 4, 0, 2.3, 0, 1.4, 6, 1, { cavalry: 2.5 }, null, '🔱', 'Kargı (mızrak) taşıyan ucuz piyade. Süvariye karşı güçlü.'),
  swordsman: U('swordsman', 'Alp', 'infantry', 1, { food: 45, gold: 25 }, 22, 60, 7, 1, 2.2, 0, 1.4, 6, 1, { building: 1.5, siege: 1.5 }, null, '⚔️', 'Bozkırın yiğit kılıççısı. Dengeli yakın dövüş piyadesi.'),
  archer: U('archer', 'Kemankeş', 'ranged', 1, { wood: 40, gold: 25 }, 22, 42, 7, 0, 2.3, 5, 1.8, 7, 1, { infantry: 1.4 }, 'arrow', '🏹', 'Türk yayıyla ok atan menzilli birlik. Piyadeye karşı etkili.'),
  lightcav: U('lightcav', 'Akıncı', 'cavalry', 1, { food: 60, gold: 15 }, 24, 60, 6, 0, 4.2, 0, 1.5, 8, 1, { ranged: 1.5, siege: 2.5 }, null, '🐎', 'Hızlı akıncı. Okçulara karşı güçlü.'),
  heavyinf: U('heavyinf', 'Serdengeçti', 'infantry', 2, { food: 50, gold: 60 }, 26, 80, 14, 1, 2.5, 0, 1.4, 6, 1, { building: 1.5, siege: 1.5 }, null, '🛡️', 'Ölümü göze alan, yüksek zırhlı seçkin ağır piyade.'),
  crossbow: U('crossbow', 'Zenberekçi', 'ranged', 2, { wood: 45, gold: 45 }, 25, 54, 15, 0, 2.2, 6, 3.0, 8, 1, { infantry: 1.5, cavalry: 1.3 }, 'arrow', '🎯', 'Zenberek (arbalet) kullanan güçlü menzilli birlik.'),
  knight: U('knight', 'Sipahi', 'cavalry', 2, { food: 70, gold: 85 }, 30, 118, 12, 3, 3.5, 0, 1.6, 7, 1, { ranged: 1.4, siege: 3.7 }, null, '🏇', 'Tımarlı, zırhlı ağır süvari.'),
  ram: U('ram', 'Koçbaşı', 'siege', 2, { wood: 160, gold: 60 }, 36, 200, 4, 2, 1.3, 0, 3, 5, 2, { building: 12 }, null, '🪵', 'Üstü ıslak keçeyle örtülü koçbaşı: demir başlıklı ağır kütük kapıları ve surları döver. Sadece binalara saldırır.'),
  catapult: U('catapult', 'Mancınık', 'siege', 2, { wood: 150, gold: 120, stone: 50 }, 40, 85, 30, 0, 1.3, 8, 5, 9, 3, { building: 3, tower: 13 }, 'stone', '☄️', 'Halatla çekilen kollu mancınık: adamlar halatlara asılıp taşı savurur. Uzaktan binaları ve kuleleri döver.'),
  // (owner 2026-12-23 "ergenekon ocağı ve mancınık otağı gibi yerlerden çıkan silahlar arttırılmalı") volley n: shoots at n
  // foes round its target at once; ownRange: keeps its own range (the other siege engines reach as far as a tower)
  okaraba: Object.assign(U('okaraba', 'Oklu Araba', 'siege', 2, { wood: 130, gold: 80 }, 36, 85, 9, 0, 1.45, 7, 3.4, 9, 2, { infantry: 1.4, ranged: 1.4, building: 0.3 }, 'arrow', '🏹', 'Tekerlekli çoklu yay: aynı anda 5 düşmana ok yağdırır. Piyade ve okçu kalabalıklarına karşı güçlü; binalara neredeyse işlemez, süvariye karşı zayıf.'), { volley: 5, ownRange: true, ram: false }),
  neftatan: Object.assign(U('neftatan', 'Neftatan', 'siege', 3, { wood: 160, gold: 150, stone: 40 }, 42, 170, 25, 2, 1.35, 4.5, 2.8, 9, 3, { infantry: 1.3, building: 1.8, tower: 2.5 }, 'arrow', '🔥', 'Körüklü neft arabası: yakından alev püskürtür, vurduğu yerin çevresini de yakar. Sıkışık ordulara ve binalara karşı çok güçlü, ama düşmana sokulması gerekir.'), { spl: 1.9, ownRange: true }),
  musketeer: U('musketeer', 'Okçu Yeniçeri', 'ranged', 3, { food: 45, gold: 65 }, 26, 80, 22, 2, 2.2, 7.5, 2.6, 9, 1, { cavalry: 0.9, infantry: 1.35 }, 'arrow', '🔫', 'Kapıkulu ocağının börklü okçu piyadesi: yay ve pala taşır. Süvariye ve piyadeye karşı dengeli.'),
  // (owner 2026-12-14) the melee and the mounted Yeniçeri, beside the archer one above
  yeniceri: U('yeniceri', 'Kılıçlı Yeniçeri', 'infantry', 3, { food: 55, gold: 60 }, 26, 108, 15, 3, 2.3, 0, 1.4, 7, 1, { building: 1.3, siege: 1.5 }, null, '⚔️', 'Kapıkulu ocağının börklü yaya askeri: yatağan ve kalkanla yakın dövüşür. Dayanıklı ve hızlı.'),
  atliyeniceri: U('atliyeniceri', 'Atlı Yeniçeri', 'cavalry', 3, { food: 75, gold: 90 }, 30, 150, 14, 3, 3.5, 0, 1.5, 8, 1, { ranged: 1.4, siege: 2 }, null, '🐎', 'Börklü Yeniçeri atlısı: kılıçla okçulara ve kuşatma araçlarına dalar.'),
  cannon: Object.assign(U('cannon', 'Çark Yayı', 'siege', 3, { wood: 180, gold: 150, stone: 40 }, 45, 130, 30, 0, 1.2, 9, 3.2, 10, 3, { infantry: 1.5, cavalry: 1.3, building: 1.5, tower: 4 }, 'arrow', '🏹', 'Tekerlekli dev yay: çarkla gerilip iri oklar atar. Piyade ve süvari kalabalıklarına karşı güçlü, surlara karşı zayıf.'), { bolt: true }),   // (a heavy bolt: an arrow with the crossbow's flat flight, Game._fire)
  cuirassier: U('cuirassier', 'Kapıkulu Süvarisi', 'cavalry', 3, { food: 95, gold: 120 }, 32, 195, 16, 5, 3.35, 0, 1.5, 7, 1, { ranged: 1.4, siege: 4.1 }, null, '🦄', 'Sultanın seçkin, zırhlı atlısı. Okçulara ve kuşatma silahlarına karşı çok güçlü.'),
  rifleman: U('rifleman', 'Gökbörü Okçusu', 'ranged', 4, { food: 50, gold: 75 }, 24, 68, 24, 2, 2.65, 8, 2, 10, 1, { cavalry: 0.95, infantry: 1.25 }, 'arrow', '🎖️', 'Kalpaklı, Gök Tengri’nin seçkin okçusu: hızlı ve sert ok atar. Süvariye karşı güçlü.'),
  artillery: U('artillery', 'Büyük Mancınık', 'siege', 4, { wood: 220, gold: 250, stone: 120 }, 50, 120, 48, 1, 1.2, 11, 6, 12, 3, { building: 5.8, cavalry: 0.6, tower: 10 }, 'stone', '🧨', 'Karşı ağırlıklı dev mancınık: kocaman ağırlık sandığı düşerken kolu savurur, en iri taşları en uzağa atar, binaları yerle bir eder.'),
  demirkoc: Object.assign(U('demirkoc', 'Demir Koçbaşı', 'siege', 4, { wood: 260, gold: 170, stone: 80 }, 46, 520, 9, 6, 1.25, 0, 3, 6, 3, { building: 15 }, null, '🐏', 'Demir levhayla kaplı dev koçbaşı: okların altında surlara yürür, kapıları birkaç vuruşta parçalar. Sadece binalara saldırır.'), { ram: true }),
  gokates: Object.assign(U('gokates', 'Gök Ateşi', 'siege', 4, { wood: 220, gold: 240 }, 48, 120, 21, 0, 1.25, 9, 4.4, 11, 3, { infantry: 1.3, ranged: 1.3, cavalry: 1.2, building: 0.5 }, 'arrow', '🎇', 'Ergenekon ustalarının ateşli ok arabası: bir atışta 8 düşmana yanan ok savurur. Ordulara karşı çok güçlü; pahalı ve kırılgandır, binalara karşı zayıf.'), { volley: 8, ownRange: true }),
  // (owner 2026-11-24) later archery-range units: a Gunpowder-age longbow and an Industrial-age sharpshooter (longer
  // range and slower fire than the barracks' musketeer / rifleman)
  longbow: U('longbow', 'Tirendaz', 'ranged', 3, { wood: 60, gold: 40 }, 26, 46, 13, 0, 2.3, 9.5, 2, 11, 1, { infantry: 1.5 }, 'arrow', '🏹', 'Usta okçu: Türk yayıyla çok uzağa atar. Piyadeye karşı etkili, altını az harcar.'),
  sharpshooter: U('sharpshooter', 'Çakır Göz', 'ranged', 4, { wood: 50, gold: 90 }, 30, 64, 32, 1, 2.0, 11.5, 3.2, 13, 1, { infantry: 1.3 }, 'arrow', '🔭', 'Doğan gözlü usta okçu: çok uzaktan, yavaş ama sert vurur. Piyadeye karşı etkili.'),
  // (owner 2026-11-24) final forms of the spear and sword lines: unlocked by a barracks tech (reqTech) in the
  // Industrial Age; the tech turns every living unit of the old line into the new one and the old one is no longer
  // trained (UNITS[from].upgradedBy, see Game._upgradeLine)
  bayonet: Object.assign(U('bayonet', 'Kargı Başı', 'infantry', 4, { food: 70, wood: 30, gold: 35 }, 22, 125, 11, 3, 1.95, 0, 1.4, 7, 1, { cavalry: 3 }, null, '🗡️', 'Kargıcının son hâli: uzun kargılı, kalkanlı seçkin piyade. Süvariye karşı çok güçlü.'), { reqTech: 'bayonetdrill' }),
  guardsman: Object.assign(U('guardsman', 'Bostancı', 'infantry', 4, { food: 70, gold: 70 }, 26, 140, 15, 4, 1.85, 0, 1.4, 7, 1, { building: 1.5, siege: 1.5 }, null, '💂', 'Alp’in son hâli: sarayın seçkin, zırhlı muhafızı.'), { reqTech: 'guardregiment' }),
  // (owner 2026-11-21) the healer: a hooded woman trained at the temple; from the Bronze Age casts a magic bolt (HEALER_BOLT in game.js), heals the friendly living
  // units around her every second, in combat too (see Game._healTick, HEALER_AGE in game.js: one target in the Stone Age, then an area growing per age)
  healer: U('healer', 'Kam Ana', 'support', 0, { food: 60, gold: 40 }, 28, 40, 0, 0, 2.2, 0, 1, 11, 1, {}, null, '🧙‍♀️', 'Göğe yakaran kadın şaman. Dost birlikleri savaş sırasında da iyileştirir. Yaratılış Çağı’nda en yaralı tek birliği, sonra çevresindeki herkesi; alanı (6-8 kare) ve hızı (2-6 can/sn) her çağda artar. Bozkurt Çağı’ndan itibaren düşmana büyü oku atar, Ergenekon Çağı’ndan itibaren oku küçük bir alana vurur.'),
  // (owner 2026-12-14) temple shaman warriors: the Kara Kam throws a spirit fire (a magic bolt splashing spl, like Şahmaran),
  // the Baksı beats a drum that slows the foes around him (drum: { r, k } in Game._speed) and fights with his staff
  karakam: Object.assign(U('karakam', 'Kara Kam', 'ranged', 1, { food: 55, gold: 65 }, 26, 52, 7, 0, 2.2, 7, 2.6, 9, 1, { infantry: 1.2 }, 'arrow', '🔥', 'Kara yüzlü şaman: uzaktan ruh ateşi fırlatır, vurduğu yerin çevresindeki düşmanları da yakar.'), { spl: 1.2 }),
  baksi: Object.assign(U('baksi', 'Baksı', 'infantry', 2, { food: 60, gold: 45 }, 26, 85, 8, 1, 2.2, 0, 1.5, 8, 1, {}, null, '🥁', 'Davullu şaman: davulunun sesi çevresindeki düşmanları yavaşlatır, asasıyla da vurur.'), { drum: { r: 5, k: 0.75 } }),
  // Turkish myth and steppe units (2026-12-13): trained at the temple (Bozkurt, Tepegöz, Şahmaran) and the stable
  // (Atlı Okçu). Titans (titan: true) cost bor, take a lot of population and are capped at TITAN_MAX of each a player
// (game.js); class bonuses do not apply to them, only bonus.titan (the Demir Kazık).
  bozkurt: U('bozkurt', 'Bozkurt', 'cavalry', 1, { food: 65 }, 20, 55, 4, 0, 3.0, 0, 1.2, 8, 1, { ranged: 1.5, siege: 2 }, null, '🐺', 'Asena’nın soyundan gök yeleli kurt, Çiftlik’te ongun olarak yetişir. Hızlı ve ucuz; okçulara ve kuşatma silahlarına karşı güçlü, kargıcılara karşı zayıf.'),
  atliokcu: U('atliokcu', 'Atlı Okçu', 'cavalry', 1, { food: 60, wood: 30, gold: 30 }, 26, 68, 6, 0, 3.6, 4.5, 1.8, 8, 1, { infantry: 1.3 }, 'arrow', '🏇', 'Bozkırın simgesi: at üstünden ok atan hızlı süvari. Piyadeye karşı etkili, kargıcılara karşı zayıf.'),
  tepegoz: Object.assign(U('tepegoz', 'Tepegöz', 'infantry', 2, { food: 800, wood: 150, gold: 250, bor: 150 }, 70, 1600, 48, 6, 1.3, 0, 2.4, 8, 20, { building: 2.5, infantry: 1.4, cavalry: 1.3 }, null, '👁️', 'Yakın dövüş titanı: Dede Korkut’un tek gözlü devi. Çok dayanıklı; kocaman sopasıyla binaları, piyadeyi ve atlıyı ezer. 20 nüfus, bor ister; her titandan aynı anda en çok 3 tane.'), { titan: true }),
  // (spl: a magic bolt like the healer's, splashing half its damage on enemies within spl tiles of the target)
  sahmaran: Object.assign(U('sahmaran', 'Şahmaran', 'ranged', 3, { food: 500, wood: 300, gold: 400, bor: 150 }, 65, 520, 42, 1, 1.6, 9, 2.8, 11, 15, { cavalry: 1.5, infantry: 1.2 }, 'arrow', '🐍', 'Uzak dövüş titanı: yılanların şahı. Uzaktan zehirli büyü fırlatır, vurduğu yerin çevresine de hasar verir; ama kırılgandır. 15 nüfus, bor ister; her titandan aynı anda en çok 3 tane.'), { spl: 2, titan: true }),
  // (2026-12-13) the strongest titan: Evren, the dragon-serpent of Turkish myth; breathes fire a short way, splashing half its damage around (spl)
  evren: Object.assign(U('evren', 'Evren', 'infantry', 4, { food: 1300, wood: 600, gold: 700, bor: 300 }, 100, 3200, 60, 8, 1.2, 5, 2.6, 12, 40, { building: 2, siege: 1.5, infantry: 1.2, cavalry: 1.2, ranged: 1.2 }, 'arrow', '🐉', 'Ateş titanı: göğü saran ejder-yılan Evren. Yakından ateş püskürür, çevresindeki herkesi yakar; binalara karşı güçlü, çok dayanıklı ve pahalıdır. 40 nüfus, bor ister; her titandan aynı anda en çok 3 tane.'), { spl: 2.5, titan: true }),
  // Erlik Han, lord of the underworld (owner 2026-12-23: one only, the price of the other three titans together; he keeps away
  // from the fight, sends his Körmös, gives life to them and to the army, and nobody may regret choosing him).
  // raise: every living unit that falls within r tiles rises as unit on his side (max at a time, each UNITS.kormos.life s);
  // lord: see Game._lordTick (r: how far his gift of life and his might reach; pool: hp a second to share, each: at most a head)
  erlik: Object.assign(U('erlik', 'Erlik Han', 'infantry', 4, { food: 2600, wood: 1000, gold: 1400, bor: 600 }, 200, 5200, 46, 6, 1.35, 9, 2.4, 13, 75, { infantry: 1.3, cavalry: 1.2 }, 'arrow', '💀', 'Yeraltının hanı, kara boğasının üstünde. Yalnız bir tane olabilir, öteki üç titanın toplamı kadar tutar. Savaşı uzaktan yönetir: Körmösleri yerden kaldırıp düşmana sürer, önce onlara sonra orduna can verir, çevresindeki ordu %20 daha sert vurur. Yakınında düşen her canlı bir Körmös olur (en çok 14). 75 nüfus.'), { titan: true, max: 1, spl: 2, raise: { r: 11, max: 14, unit: 'kormos' }, lord: { r: 11, call: { every: 8, n: 4, reach: 14 }, pool: 80, each: 12, might: 0.2 } }),
  kormos: Object.assign(U('kormos', 'Körmös', 'infantry', 4, {}, 1, 110, 15, 1, 2.4, 0, 1.3, 8, 0, { building: 0.6 }, null, '👻', 'Erlik Han’ın yeraltından kaldırdığı ruh savaşçısı. Üretilemez; 45 saniye sonra dağılır.'), { life: 45 }),
  // --- naval (ships: naval:true, cls 'ship', live only on water tiles 3/4) ---
  fishboat: Object.assign(U('fishboat', 'Balıkçı Teknesi', 'ship', 0, { wood: 60 }, 22, 60, 0, 0, 2.6, 0, 2, 7, 1, {}, null, '🎣', 'Balık sürülerinden yiyecek toplar ve en yakın iskeleye taşır.'), { naval: true, fish: 1 }),
  // (owner 2026-12-23 "iskeleden başka birimler çıkmalı, denizden yemek üretimi arttırılmalı") the big fishing barge (fish:
  // rate and load times that much), the short-range fire boat and the marines, a land unit trained at the dock (amph: a
  // ford does not slow him)
  mavna: Object.assign(U('mavna', 'Balıkçı Mavnası', 'ship', 2, { wood: 150 }, 34, 150, 0, 1, 2.2, 0, 2, 7, 2, {}, null, '🐟', 'Büyük ağlı balıkçı gemisi: tekneden iki kat hızlı balık tutar ve iki kattan fazla taşır.'), { naval: true, fish: 2.3, slotOf: 'fishboat' }),
  neftkayigi: Object.assign(U('neftkayigi', 'Neft Kayığı', 'ship', 2, { wood: 130, gold: 80 }, 34, 180, 10, 2, 3.0, 5, 2.4, 9, 2, { ship: 1.5, building: 1.1 }, 'arrow', '🔥', 'Hızlı kayık: yakından neft püskürtür, vurduğu yerin çevresini de yakar. Kalabalık filolara karşı güçlü, uzaktan vuran gemilere karşı zayıf.'), { naval: true, spl: 1.8, ownRange: true }),
  levent: Object.assign(U('levent', 'Levent', 'infantry', 2, { food: 55, wood: 25, gold: 35 }, 24, 78, 10, 1, 2.45, 0, 1.4, 7, 1, { building: 1.5, siege: 1.6 }, null, '🪝', 'İskelede yetişen deniz askeri: kıyı baskınlarının çevik yağmacısı. Sığ suda yavaşlamaz; bina ve kuşatma silahlarına karşı güçlü.'), { amph: true }),
  transport: Object.assign(U('transport', 'Nakliye Gemisi', 'ship', 1, { wood: 120 }, 30, 160, 0, 2, 2.8, 0, 2, 7, 1, {}, null, '⛵', 'Silahsız. 50 kara birliğini kıyıdan kıyıya taşır. Bir oyuncunun en çok 5 nakliye gemisi olur.'), { naval: true, cargo: 50, max: 5 }),
  galley: Object.assign(U('galley', 'Kadırga', 'ship', 1, { wood: 110, gold: 40 }, 30, 150, 6, 1, 2.9, 8, 2, 9, 2, { ship: 1.2, building: 0.8 }, 'arrow', '🚣', 'Ok atan savaş gemisi. Gemilere ve kıyıdaki birliklere saldırır.'), { naval: true }),
  galleon: Object.assign(U('galleon', 'Baştarda', 'ship', 3, { wood: 220, gold: 120 }, 40, 320, 22, 3, 2.5, 12, 4, 13, 3, { ship: 1.6, building: 1.8 }, 'stone', '🚢', 'Büyük kürekli savaş gemisi: güvertesindeki mancınıklarla gemilere ve kıyı binalarına taş atar.'), { naval: true }),
  ironclad: Object.assign(U('ironclad', 'Ejder Gemisi', 'ship', 4, { wood: 200, gold: 220, stone: 80 }, 45, 520, 34, 6, 2.6, 13, 4, 14, 3, { ship: 1.6, building: 2 }, 'stone', '⚓', 'Ejder başlı, bronz kaplı amiral gemisi; ateşli taşlar atar. Denizlerin hâkimi.'), { naval: true }),
};
// (owner 2026-11-25: "askerlerin hızı çok yavaş") soldiers walk faster; villagers, carts and trains unchanged.
// (owner 2026-11-25, naval rework) every ship (warships, fishing boats, transports, trade ships) sails 1.8x faster.
const SOLDIER_SPEED = { infantry: 1.4, ranged: 1.4, support: 1.4, cavalry: 1.4, siege: 1.4, ship: 1.8 };
UNITS.ram.ram = true;
// fishing boats of every size; rams of every size (only buildings)
export const isFisher = (type) => !!(UNITS[type] && UNITS[type].fish);
export const isRam = (type) => !!(UNITS[type] && UNITS[type].ram);
for (const u of Object.values(UNITS)) { const k = SOLDIER_SPEED[u.cls]; if (k) u.speed = Math.round(u.speed * k * 100) / 100; }

function B(id, name, age, cost, time, hp, size, popCap, trains, researches, dropoff, atk, range, los, icon, desc) {
  return { id, name, age, cost, time, hp, size, popCap, trains, researches, dropoff, atk, range, los, icon, desc };
}

// workers: the plain villager and the three specialists. spec: the one job of a specialist, as the resource tile types it
// works (manual orders) and the ones it picks by itself (auto: no live wolves / bears, no bor before it is wanted).
for (const t of ['villager', 'oduncu', 'madenci']) UNITS[t].worker = true;
UNITS.oduncu.spec = 'wood'; UNITS.madenci.spec = 'mine';
UNITS.oduncu.short = 'Oduncu'; UNITS.madenci.short = 'Madenci';   // (narrow HUD lists)
export const SPEC_JOBS = {
  wood: { work: { tree: 1 }, auto: ['tree'] },
  mine: { work: { stone: 1, gold: 1, bor: 1 }, auto: ['stone', 'gold'] },
};
export const SPEC_RATE = 1.6, SPEC_CARRY = 10;   // gather speed x1.6 at their job, +10 load
export const SPEC_UNITS = ['oduncu', 'madenci'];
export const isWorker = (type) => !!(UNITS[type] && UNITS[type].worker);
export const specOf = (type) => (UNITS[type] && UNITS[type].spec) || null;
// a drop-off camp (lumber camp, mining camp, storage): a drop-off whose only units, if any, are specialists
export const isDropCamp = (type) => { const d = BUILDINGS[type]; return !!d && !!d.dropoff && !(d.trains || []).some(u => !(UNITS[u] && UNITS[u].spec)); };

export const BUILDINGS = {
  towncenter: B('towncenter', 'Kağan Otağı', 0, { wood: 400, stone: 200 }, 90, 2400, 4, 5, ['villager'], ['basket', 'loom', 'wheelbarrow', 'feltvest', 'backpack'], RES.concat('bor'), 6, 7, 10, '🏛️', 'Köylü üretir, tüm kaynaklar teslim alınır, çağ atlanır ve ekonomi geliştirmeleri araştırılır. +5 nüfus kapasitesi, okla kendini savunur.'),
  house: B('house', 'Ev', 0, { wood: 30 }, 15, 500, 2, 5, [], [], null, 0, 0, 4, '🏠', '+5 nüfus kapasitesi.'),
  farm: B('farm', 'Tarla', 1, { wood: 150 }, 30, 600, 3, 0, [], ['plow', 'crop', 'irrigation', 'fertilizer', 'thresher'], null, 0, 0, 3, '🌾', 'Ortada ambar, çevresinde 8 parsel: her parselde bir çiftçi ekip biçer, ürünü ambara taşır. Tarım geliştirmeleri ambarda araştırılır.'),
  barracks: B('barracks', 'Er Otağı', 0, { wood: 125 }, 30, 1200, 3, 0, ['spearman', 'swordsman', 'heavyinf', 'musketeer', 'yeniceri', 'rifleman', 'bayonet', 'guardsman'], ['drill', 'forcedmarch', 'bayonetdrill', 'guardregiment'], null, 0, 0, 6, '⚔️', 'Piyade birlikleri üretir (Kargıcı, Alp, Serdengeçti, Yeniçeri, Gökbörü Okçusu) ve piyade geliştirmeleri araştırır.'),
  archery: B('archery', 'Kemankeş Meydanı', 1, { wood: 150 }, 30, 1100, 3, 0, ['archer', 'crossbow', 'longbow', 'sharpshooter'], [], null, 0, 0, 6, '🏹', 'Menzilli birlikler üretir (Kemankeş, Zenberekçi, Tirendaz, Çakır Göz).'),
  stable: B('stable', 'Çiftlik', 1, { wood: 150 }, 30, 1100, 3, 0, ['lightcav', 'atliokcu', 'bozkurt', 'knight', 'atliyeniceri', 'cuirassier'], ['husbandry', 'bloodlines', 'warhorses', 'steelshoes', 'barding', 'chainbarding', 'cuirass', 'steelcuirass'], null, 0, 0, 6, '🐴', 'At ve kurt yetiştirilen bozkır çiftliği: süvarileri (Akıncı, Atlı Okçu, Sipahi, Kapıkulu Süvarisi) ve Bozkurt’u üretir; süvari hızı, canı ile zırh geliştirmeleri araştırır.'),
  blacksmith: B('blacksmith', 'Temirci Ocağı', 1, { wood: 150 }, 30, 1100, 3, 0, [], ['forging', 'ironcast', 'steel', 'dropforge', 'fletching', 'bodkin', 'cartridge', 'minieball', 'scale', 'plate', 'buffcoat', 'helmet',], null, 0, 0, 6, '⚒️', 'Piyade, menzilli birlik ve süvari için silah saldırısı, menzil ve zırh geliştirmeleri araştırır.'),
  market: B('market', 'Pazar', 1, { wood: 150 }, 30, 1100, 3, 0, [], ['coinage'], null, 0, 0, 6, '⚖️', 'Altın karşılığı kaynak alım-satımı ve doğrudan kaynak takası yapılır. Ticaret oranı geliştirmesi araştırılır.'),
  storage: B('storage', 'Ambar', 0, { wood: 80 }, 20, 700, 2, 0, [], ['handcart', 'weighbridge', 'freightwagon'], RES.concat('bor'), 0, 0, 5, '📦', 'Tüm kaynaklar için teslim noktası. Köylü taşıma kapasitesi ve hızı geliştirmeleri araştırılır.'),
  tower: B('tower', 'Kule', 1, { stone: 300, wood: 100 }, 35, 900, 1, 0, [], [], null, 9, 8, 9, '🗼', 'Yaklaşan düşmanlara ok atar. Her çağda hasarı +5, Ergenekon Çağı’ndan itibaren menzili +1 artar.'),
  wall: B('wall', 'Sur', 1, { stone: 50 }, 12.5, 900, 1, 0, [], [], null, 0, 0, 2, '🧱', 'Basılı tutup sürükleyerek sur hattı çiz. Köylüler parçaları sırayla örer.'),
  gate: B('gate', 'Kapı', 1, { stone: 75 }, 30, 1200, 1, 0, [], [], null, 0, 0, 3, '🚪', 'Yalnızca kendi ve müttefik birliklerin geçebilir. Seçip kilitleyebilir veya tekrar açabilirsin.'),
  university: B('university', 'Bilgeler Otağı', 2, { wood: 200, gold: 100, stone: 100 }, 40, 1300, 3, 0, [], ['masonry', 'architecture', 'concrete', 'arrowslits', 'shrapnel', 'guardtower', 'fortify', 'bastion', 'ballistics'], null, 0, 0, 6, '🎓', 'Bina ve sur dayanıklılığı, kule/kale saldırısı ve kuşatma mühendisliği geliştirmeleri araştırır.'),
  // (2026-12-13) anti-titan defence: a huge iron spear thrower. KAZIK_TITAN_ATK against titans and only d.atk
  // against anything else; no towerAtk / age bonus; titans first (game.js _updateBuilding)
  kazik: B('kazik', 'Demir Kazık', 2, { stone: 350, gold: 300, bor: 100 }, 60, 2200, 2, 0, [], [], null, 4, 9, 11, '📍', 'Titan avcısı: dev demir kargılar fırlatır. Titanlara her atışta 250 hasar verir ama diğer birliklere neredeyse hiç (4) işlemez. Önce titanları hedefler; geliştirmelerden ve çağ bonusundan etkilenmez.'),
  otuken: B('otuken', 'Ulu Kurgan', 2, { wood: 250, stone: 400, gold: 200, bor: 50 }, 80, 3200, 4, 0, ['tepegoz', 'sahmaran', 'evren', 'erlik'], [], null, 0, 0, 8, '🏔️', 'Kadim bahadırların yattığı dev kurgan: titanlar (Tepegöz, Şahmaran, Evren, Erlik Han) burada uyanır. Bor ister; her titandan en çok 3, Erlik Han’dan 1 tane.'),
  castle: B('castle', 'Ordu Kalesi', 2, { stone: 600, gold: 200 }, 120, 4000, 4, 10, [], ['garrisonart', 'casemate'], null, 12, 9, 11, '🏰', 'Güçlü savunma yapısı: her 2 saniyede 3 hedefe birden ok yağdırır, saldırısı her çağda artar. En az kuleler kadar uzağa vurur.'),
  siege: B('siege', 'Mancınık Ocağı', 2, { wood: 200, stone: 100 }, 40, 1200, 3, 0, ['ram', 'catapult', 'okaraba', 'cannon', 'neftatan'], ['siegecraft', 'guncarriage', 'steelcarriage'], null, 0, 0, 6, '🛠️', 'Kuşatma silahları üretir (Koçbaşı, Mancınık, Oklu Araba, Çark Yayı, Neftatan) ve kuşatma hızı ile dayanıklılık geliştirmeleri araştırır.'),
  factory: B('factory', 'Ergenekon Ocağı', 4, { wood: 300, stone: 200, gold: 200 }, 60, 2200, 4, 0, ['artillery', 'cannon', 'neftatan', 'gokates', 'demirkoc'], ['assembly', 'steam', 'rifling', 'explosives'], null, 0, 0, 7, '🏭', 'Demir dağı eriten ocak: ağır kuşatma silahları üretir (Büyük Mancınık, Çark Yayı, Neftatan, Gök Ateşi, Demir Koçbaşı) ve üretim hızı, ekonomi ile silah geliştirmeleri araştırır.'),
  lumbercamp: B('lumbercamp', 'Baltacı Yurdu', 0, { wood: 70 }, 18, 600, 2, 0, ['oduncu'], ['axe', 'saw', 'twomansaw', 'steamsaw'], ['wood'], 0, 0, 5, '🪵', 'Odun teslim noktası. Odun toplama hızı geliştirmeleri araştırılır.'),
  minecamp: B('minecamp', 'Maden Ocağı', 0, { wood: 70 }, 18, 600, 2, 0, ['madenci'], ['pickaxe', 'shaft', 'blasting', 'steampump'], ['stone', 'gold', 'bor'], 0, 0, 5, '⛏️', 'Taş, altın ve bor teslim noktası. Taş ve altın toplama hızı geliştirmeleri araştırılır.'),
  temple: B('temple', 'Tapınak', 0, { wood: 150, stone: 75 }, 35, 1100, 3, 0, ['healer', 'karakam', 'baksi'], ['herbs', 'townwatch', 'umay', 'yersu', 'kut', 'medicine', 'ulgen', 'hospital', 'tengri'], null, 0, 0, 7, '⛩️', 'Şamanları yetiştirir (Kam Ana, Kara Kam, Baksı); Umay Ana, Yer-Su, Kut, Ülgen ve Gök Tengri’nin kutsamalarıyla can, şifa ve dayanıklılık geliştirmeleri araştırır. 7 kare içindeki dost birlikleri savaş dışında yavaşça iyileştirir (1 can/sn).'),
  academy: B('academy', 'Kurultay', 3, { wood: 250, stone: 150, gold: 200 }, 50, 1500, 3, 0, [], ['formation', 'corning', 'conscription', 'siegeeng', 'mobilization', 'smokeless'], null, 0, 0, 6, '🎖️', 'İleri askeri araştırmalar: eğitim hızı, piyade canı, menzilli hasar ve kuşatma menzili geliştirmeleri.'),
  dock: B('dock', 'İskele', 0, { wood: 150 }, 35, 1200, 3, 0, ['fishboat', 'mavna', 'transport', 'levent', 'galley', 'neftkayigi', 'galleon', 'ironclad'], ['nets', 'trawl', 'shipwright', 'gunnery', 'careening', 'copper', 'turret'], null, 0, 0, 6, '⚓', 'Kıyıya kurulur (7x7 alanda en az 6 su, 7 kara karesi; ağaç, taş veya balık olmamalı). Gemi ve deniz askeri (Levent) üretir, balıkçı teknelerinin teslim noktasıdır ve denizcilik geliştirmeleri araştırılır.'),
  bank: B('bank', 'Hazine', 3, { wood: 200, stone: 200, gold: 150 }, 50, 1400, 3, 0, [], ['banking', 'guilds', 'centralbank'], null, 0, 0, 6, '🏦', 'Her hazine 3 saniyede +1 altın kazandırır (en fazla 3 hazine sayılır). Hazine araştırmaları.'),
  pasture: B('pasture', 'Ağıl', 0, { wood: 130 }, 25, 500, 3, 0, [], ['breeding', 'clover', 'winterfold', 'fodder', 'dairy'], null, 0, 0, 3, '🐑', 'Koyun ağılı: koyunlar otlayıp yavaşça 8\'e çoğalır ve kimse çalışmasa da az ama düzenli yiyecek verir. En fazla 6 köylü içeride çalışıp çok daha fazlasını toplar.'),
};
// The pasture went 4 -> 6 on 2026-11-17 (owner: "it looks far too small next to everything").
// Buildings in real proportion to the people (owner decision 2026-11-13): footprints grow ~1.7x, the models
// keep their design and are drawn scaled by size / baseSize. Towers became 3x3 on 2026-11-14 (owner: walls and towers
// looked tiny next to the bigger buildings). Walls, gates and the dock keep their size (wall lines, the dock's
// water footprint); walls and gates are drawn taller instead. A building in an old save keeps the size it was built with.
// (owner 2026-11-20: the generated models stay as big as they were drawn on 2026-11-17 - 1.44x their footprint, the
// stable 2.16x - and the footprints grow to them instead, so the foundation, the selection square, the click area and
// the blocking all match the building: 6 -> 9, 5 -> 7, 3 -> 4, the stable 5 -> 9. The bank keeps 5 (the owner asked
// for a smaller bank: its model now fills its 5x5), the tower 3 (wall lines), the farm 12.)
export const BUILDING_SIZES = { towncenter: 9, castle: 9, factory: 9, house: 4, tower: 3, storage: 4, lumbercamp: 4, minecamp: 4, farm: 12, pasture: 9,
  barracks: 7, archery: 7, stable: 9, blacksmith: 7, market: 7, university: 7, siege: 7, temple: 7, academy: 7, bank: 5, dock: 7 };
for (const [k, b] of Object.entries(BUILDINGS)) { b.baseSize = b.size; if (BUILDING_SIZES[k]) b.size = BUILDING_SIZES[k]; }
// the farm (2026-11-13): one 12x12 piece = 3x3 cells of 4 tiles, a granary in the middle and 8 plots around it,
// one farmer per plot. Its model is drawn at its real size (not scaled).
export const FARM_SLOTS = 8;
BUILDINGS.farm.baseSize = BUILDINGS.farm.size;

// (owner 2026-12-23 "savunma silahları çeşitlendirilmeli") what a tower or a castle shoots, chosen on the building
// (Game.cmdTowerArm) and paid once each time: mul x its attack, rof s between shots, range tiles added, spl splash
// radius (half damage), first: the classes it picks first, bonus per class, min: no shot at foes nearer than this
export const TOWER_ARMS = {
  ok: { name: 'Okçular', age: 1, cost: {}, mul: 1, rof: 2, range: 0, proj: 'arrow', icon: 'u-archer', desc: 'Dengeli: düzenli aralıklarla ok atar.' },
  zenberek: { name: 'Zenberek', age: 2, cost: { wood: 80, gold: 100 }, mul: 1.7, rof: 3.2, range: 0, proj: 'arrow', bolt: 1, first: ['cavalry', 'siege'], bonus: { cavalry: 1.6, siege: 1.8, titan: 1.8 }, icon: 'u-crossbow', desc: 'Ağır demir oklar: süvariye, kuşatma silahlarına ve titanlara karşı güçlü, ama yavaş atar.' },
  neft: { name: 'Neft Kazanı', age: 2, cost: { wood: 60, stone: 80, gold: 60 }, mul: 0.85, rof: 2, range: -2.5, proj: 'arrow', spl: 2.2, bonus: { infantry: 1.3 }, icon: 'u-neftatan', desc: 'Yanan neft döker: dibine sokulan kalabalığı topluca yakar, ama menzili kısadır.' },
  tas: { name: 'Taş Mancınığı', age: 3, cost: { wood: 120, stone: 120, gold: 60 }, mul: 2, rof: 5, range: 2, proj: 'stone', spl: 0, first: ['siege', 'ranged'], bonus: { siege: 2.2, ranged: 1.2 }, min: 3.5, icon: 'u-catapult', desc: 'En uzağa taş atar: kuşatma silahlarını ve okçuları uzaktan döver. Yavaştır, dibindeki düşmanı vuramaz.' },
};
function T(id, name, desc, age, cost, time, cat, icon, fx) { return { id, name, desc, age, cost, time, cat, icon, fx }; }
export const TECHS = {
  axe: T('axe', 'Taş Balta', 'Odun toplama +%25', 0, { food: 40, wood: 40 }, 20, 'eco', '🪓', { gather: { wood: 0.25 } }),
  basket: T('basket', 'Sepet', 'Taşıma kapasitesi +5', 0, { food: 40, wood: 40 }, 20, 'eco', '🧺', { carry: 5 }),
  pickaxe: T('pickaxe', 'Kazma', 'Taş ve altın toplama +%25', 1, { food: 50, wood: 75 }, 25, 'eco', '⛏️', { gather: { stone: 0.25, gold: 0.25 } }),
  plow: T('plow', 'Saban', 'Tarla verimi +%50', 1, { wood: 75 }, 25, 'eco', '🚜', { farm: 0.5 }),
  wheelbarrow: T('wheelbarrow', 'El Arabası', 'Köylü hızı +%10, taşıma +5', 1, { food: 100, wood: 75 }, 35, 'eco', '🛞', { vspeed: 0.1, carry: 5 }),
  crop: T('crop', 'Ekim Nöbeti', 'Tarla verimi +%50', 1, { wood: 100, gold: 50 }, 35, 'eco', '🌱', { farm: 0.5 }),
  saw: T('saw', 'Hızar', 'Odun toplama +%25', 2, { gold: 100, stone: 75 }, 35, 'eco', '🪚', { gather: { wood: 0.25 } }),
  shaft: T('shaft', 'Maden Kuyusu', 'Taş ve altın toplama +%25', 2, { wood: 150, stone: 75 }, 35, 'eco', '🕳️', { gather: { stone: 0.25, gold: 0.25 } }),
  forging: T('forging', 'Dövme', 'Piyade ve süvari saldırısı +2', 1, { food: 75, gold: 75 }, 35, 'mil', '🔨', { atk: { infantry: 2, cavalry: 2 } }),
  ironcast: T('ironcast', 'Demir Döküm', 'Piyade ve süvari saldırısı +2', 2, { food: 100, gold: 200, stone: 50 }, 45, 'mil', '🗡️', { atk: { infantry: 2, cavalry: 2 } }),
  fletching: T('fletching', 'Ok Tüyü', 'Menzilli saldırı +1, menzil +1', 1, { wood: 75, gold: 60 }, 30, 'mil', '🪶', { atk: { ranged: 1 }, range: { ranged: 1 } }),
  bodkin: T('bodkin', 'Zırh Delen Uç', 'Menzilli saldırı +2, menzil +1', 2, { wood: 125, gold: 150 }, 45, 'mil', '📍', { atk: { ranged: 2 }, range: { ranged: 1 } }),
  scale: T('scale', 'Pul Zırh', 'Piyade zırhı +1', 1, { food: 50, stone: 75 }, 30, 'mil', '🥋', { armor: { infantry: 1 } }),
  plate: T('plate', 'Plaka Zırh', 'Piyade zırhı +2', 2, { food: 100, stone: 150, gold: 100 }, 45, 'mil', '🛡️', { armor: { infantry: 2 } }),
  barding: T('barding', 'At Zırhı', 'Süvari zırhı +2', 1, { food: 75, stone: 75, gold: 50 }, 35, 'mil', '🐎', { armor: { cavalry: 2 } }),
  husbandry: T('husbandry', 'At Yetiştiriciliği', 'Süvari hızı +%10', 2, { food: 75, gold: 75 }, 35, 'mil', '🥕', { speed: { cavalry: 0.1 } }),
  drill: T('drill', 'Talim', 'Piyade hızı +%10', 3, { food: 100, gold: 150 }, 40, 'mil', '🥁', { speed: { infantry: 0.1 } }),
  ballistics: T('ballistics', 'Mancınık Hesabı', 'Kuşatma saldırısı +%25', 3, { wood: 250, gold: 200 }, 50, 'mil', '📐', { atkMul: { siege: 0.25 } }),
  masonry: T('masonry', 'Duvarcılık', 'Bina dayanıklılığı +%20', 2, { wood: 150, stone: 100 }, 40, 'def', '🧱', { bhp: 0.2 }),
  architecture: T('architecture', 'Mimarlık', 'Bina dayanıklılığı +%20', 3, { wood: 250, stone: 200 }, 50, 'def', '📏', { bhp: 0.2 }),
  arrowslits: T('arrowslits', 'Mazgal', 'Kule ve kale saldırısı +3', 2, { wood: 150, gold: 100 }, 40, 'def', '🎯', { towerAtk: 3 }),
  // --- economy (new) ---
  loom: T('loom', 'Dokuma Tezgâhı', 'Köylü canı +%40', 0, { food: 50, wood: 30 }, 20, 'eco', '🧶', { vhp: 0.4 }),
  handcart: T('handcart', 'Yük Arabası', 'Köylü hızı +%10, taşıma +5', 2, { gold: 150, stone: 100 }, 40, 'eco', '🛻', { vspeed: 0.1, carry: 5 }),
  irrigation: T('irrigation', 'Sulama Kanalı', 'Tarla verimi +%25', 2, { wood: 150, stone: 100 }, 40, 'eco', '💧', { farm: 0.25 }),
  coinage: T('coinage', 'Sikke Basımı', 'Pazar takas oranı +%15', 2, { gold: 150, stone: 50 }, 35, 'eco', '🪙', { trade: 0.15 }),
  banking: T('banking', 'Hazine Defteri', 'Hazine geliri +%50', 3, { gold: 300, stone: 150 }, 50, 'eco', '💰', { bank: 0.5 }),
  guilds: T('guilds', 'Ahilik', 'Pazar takas oranı +%15', 3, { gold: 250, stone: 200 }, 50, 'eco', '🤝', { trade: 0.15 }),
  steam: T('steam', 'Kut Bereketi', 'Tüm kaynak toplama +%15', 4, { gold: 400, stone: 300 }, 60, 'eco', '🚂', { gather: { food: 0.15, wood: 0.15, stone: 0.15, gold: 0.15 } }),
  assembly: T('assembly', 'Usta Demirciler', 'Ergenekon Ocağı üretimi %50 daha hızlı', 4, { gold: 350, stone: 250 }, 55, 'eco', '⚙️', { factory: 0.5 }),
  // --- military (new) ---
  steel: T('steel', 'Çelik', 'Piyade ve süvari saldırısı +2', 3, { gold: 300, stone: 150 }, 55, 'mil', '⚔️', { atk: { infantry: 2, cavalry: 2 } }),
  bloodlines: T('bloodlines', 'Safkan Atlar', 'Süvari canı +%15', 2, { food: 150, gold: 100 }, 40, 'mil', '🐴', { hp: { cavalry: 0.15 } }),
  formation: T('formation', 'Saf Talimi', 'Piyade canı +%15', 3, { food: 150, gold: 250 }, 50, 'mil', '🪖', { hp: { infantry: 0.15 } }),
  corning: T('corning', 'Kirişli Yay', 'Menzilli birlik hasarı +%15', 3, { gold: 300, stone: 100 }, 50, 'mil', '🧪', { atkMul: { ranged: 0.15 } }),
  conscription: T('conscription', 'Tımar Düzeni', 'Tüm birlik üretimi %20 daha hızlı', 3, { food: 200, gold: 250 }, 55, 'mil', '📜', { train: 0.2 }),
  siegeeng: T('siegeeng', 'Kuşatma Mühendisliği', 'Kuşatma menzili +1', 3, { gold: 300, stone: 200 }, 55, 'mil', '🧮', { range: { siege: 1 } }),
  siegecraft: T('siegecraft', 'Kuşatma Ustalığı', 'Kuşatma silahı canı +%20', 2, { wood: 150, gold: 150 }, 45, 'mil', '🪚', { hp: { siege: 0.2 } }),
  rifling: T('rifling', 'Gök Demiri Temren', 'Menzilli saldırı +2, menzil +1', 4, { gold: 400, stone: 200 }, 60, 'mil', '🎯', { atk: { ranged: 2 }, range: { ranged: 1 } }),
  explosives: T('explosives', 'Neft Ateşi', 'Kuşatma saldırısı +%25', 4, { gold: 500, stone: 300 }, 65, 'mil', '🧨', { atkMul: { siege: 0.25 } }),
  // --- defence / support (new) ---
  herbs: T('herbs', 'Şifalı Otlar', 'Tapınak ve Kam Ana iyileştirmesi +%50', 1, { food: 75, gold: 50 }, 30, 'def', '🌿', { heal: 0.5 }),
  umay: T('umay', 'Umay Ana’nın Koruması', 'Köylü canı +%25, Tapınak ve Kam Ana iyileştirmesi +%25', 1, { food: 150, gold: 75 }, 35, 'def', '🤱', { vhp: 0.25, heal: 0.25 }),
  yersu: T('yersu', 'Yer-Su Kutsaması', 'Bina canı +%15', 2, { stone: 200, gold: 150 }, 45, 'def', '⛰️', { bhp: 0.15 }),
  kut: T('kut', 'Kut', 'Piyade, okçu ve süvari canı +%10', 2, { food: 300, gold: 200 }, 45, 'def', '✨', { hp: { infantry: 0.1, ranged: 0.1, cavalry: 0.1 } }),
  ulgen: T('ulgen', 'Ülgen’in Kalkanı', 'Piyade, okçu ve süvari zırhı +1', 3, { stone: 150, gold: 350 }, 55, 'def', '🛡️', { armor: { infantry: 1, ranged: 1, cavalry: 1 } }),
  tengri: T('tengri', 'Gök Tengri’nin Lütfu', 'Bütün birliklerin canı +%15 (titanlar dahil)', 4, { food: 600, gold: 500, bor: 50 }, 70, 'def', '☀️', { hp: { infantry: 0.15, ranged: 0.15, cavalry: 0.15, siege: 0.15, ship: 0.15, support: 0.15, civil: 0.15 } }),
  medicine: T('medicine', 'Otacılık', 'Tapınak ve Kam Ana iyileştirmesi +%100', 3, { gold: 250, stone: 100 }, 50, 'def', '⚕️', { heal: 1 }),
  townwatch: T('townwatch', 'Şehir Nöbeti', 'Bina görüş mesafesi +3', 1, { food: 75, stone: 50 }, 30, 'def', '👁️', { blos: 3 }),
  guardtower: T('guardtower', 'Gözcü Kulesi', 'Kule, kale ve kuşatma silahı menzili +1', 2, { stone: 200, gold: 100 }, 45, 'def', '🗼', { towerRange: 1 }),
  garrisonart: T('garrisonart', 'Kale Okçuları', 'Kule ve kale saldırısı +4; kule, kale ve kuşatma silahı menzili +1', 3, { stone: 300, gold: 250 }, 55, 'def', '🏰', { towerAtk: 4, towerRange: 1 }),
  fortify: T('fortify', 'Tahkimat', 'Sur ve kapı dayanıklılığı +%50', 2, { stone: 200, gold: 100 }, 45, 'def', '🏯', { wallhp: 0.5 }),
  // --- naval (researched at the dock) ---
  nets: T('nets', 'Gelişmiş Ağlar', 'Balık toplama +%25', 0, { food: 50, wood: 75 }, 25, 'eco', '🕸️', { gather: { fish: 0.25 } }),
  shipwright: T('shipwright', 'Gemi Yapımcılığı', 'Gemi canı +%20', 1, { wood: 150, gold: 75 }, 35, 'mil', '🪚', { hp: { ship: 0.2 } }),
  gunnery: T('gunnery', 'Güverte Mancınığı', 'Gemi saldırısı +3, menzil +1', 2, { wood: 150, gold: 150 }, 45, 'mil', '💥', { atk: { ship: 3 }, range: { ship: 1 } }),
  careening: T('careening', 'Karina Bakımı', 'Gemi hızı +%15, zırhı +1', 1, { wood: 100, gold: 50 }, 30, 'mil', '⛵', { speed: { ship: 0.15 }, armor: { ship: 1 } }),
  // --- pasture ---
  breeding: T('breeding', 'Seçici Islah', 'Çobanlı ağıl verimi +%50 (boş ağıl +%25)', 1, { food: 100, wood: 100 }, 35, 'eco', '🐏', { pasture: 0.5 }),
};
// --- later-age steps (owner 2026-11-20: the general tech tree runs to the last age, no building sits idle there).
// Each one continues an existing line with a step of the same size; costs and times grow with the age. No tech needs
// another one (only the age gates, as before). No more market trade steps: past +30 % the barter round trip
// (k^4 x BARTER_BONUS^2) would make resources out of nothing.
Object.assign(TECHS, {
  // pasture (its own line since 2026-11-20: the farm's techs no longer feed the pasture)
  clover: T('clover', 'Yonca Otlağı', 'Çobanlı ağıl verimi +%35 (boş ağıl +%17.5)', 1, { wood: 100, gold: 50 }, 35, 'eco', '☘️', { pasture: 0.35 }),
  winterfold: T('winterfold', 'Kış Ağılı', 'Çobanlı ağıl verimi +%25 (boş ağıl +%12.5)', 2, { wood: 150, stone: 100 }, 40, 'eco', '🏚️', { pasture: 0.25 }),
  fodder: T('fodder', 'Yem Ambarı', 'Çobanlı ağıl verimi +%25 (boş ağıl +%12.5)', 3, { wood: 250, gold: 150 }, 50, 'eco', '🌾', { pasture: 0.25 }),
  dairy: T('dairy', 'Mandıra', 'Çobanlı ağıl verimi +%25 (boş ağıl +%12.5)', 4, { wood: 300, gold: 300 }, 55, 'eco', '🥛', { pasture: 0.25 }),
  // farm
  fertilizer: T('fertilizer', 'Gübreleme', 'Tarla verimi +%25', 3, { wood: 250, gold: 150 }, 50, 'eco', '🌱', { farm: 0.25 }),
  thresher: T('thresher', 'Döven', 'Tarla verimi +%25', 4, { wood: 300, gold: 250 }, 55, 'eco', '🚜', { farm: 0.25 }),
  // town center
  feltvest: T('feltvest', 'Keçe Yelek', 'Köylü canı +%40', 3, { food: 250, gold: 150 }, 50, 'eco', '🧥', { vhp: 0.4 }),
  backpack: T('backpack', 'Heybe', 'Taşıma kapasitesi +5', 4, { food: 300, gold: 200 }, 55, 'eco', '🎒', { carry: 5 }),
  // storage
  weighbridge: T('weighbridge', 'Kantar', 'Taşıma kapasitesi +5', 3, { wood: 250, gold: 150 }, 50, 'eco', '⚖️', { carry: 5 }),
  freightwagon: T('freightwagon', 'Kağnı', 'Köylü hızı +%10, taşıma +5', 4, { wood: 300, gold: 300 }, 55, 'eco', '🚃', { vspeed: 0.1, carry: 5 }),
  // lumber camp / mine
  twomansaw: T('twomansaw', 'Çift Kollu Testere', 'Odun toplama +%25', 3, { food: 200, gold: 150 }, 50, 'eco', '🪚', { gather: { wood: 0.25 } }),
  steamsaw: T('steamsaw', 'Bıçkı Ustası', 'Odun toplama +%25', 4, { food: 250, gold: 250 }, 55, 'eco', '🪵', { gather: { wood: 0.25 } }),
  blasting: T('blasting', 'Ateşle Kaya Kırma', 'Taş ve altın toplama +%25', 3, { wood: 250, stone: 150 }, 50, 'eco', '💥', { gather: { stone: 0.25, gold: 0.25 } }),
  steampump: T('steampump', 'Su Dolabı', 'Taş ve altın toplama +%25', 4, { wood: 300, gold: 200 }, 55, 'eco', '⛽', { gather: { stone: 0.25, gold: 0.25 } }),
  // bank
  centralbank: T('centralbank', 'Devlet Hazinesi', 'Hazine geliri +%50', 4, { gold: 400, stone: 250 }, 60, 'eco', '🏦', { bank: 0.5 }),
  // dock
  trawl: T('trawl', 'Trol Ağı', 'Balık toplama +%25', 2, { food: 100, wood: 150 }, 40, 'eco', '🕸️', { gather: { fish: 0.25 } }),
  copper: T('copper', 'Bakır Kaplama', 'Gemi hızı +%10, zırhı +1', 3, { wood: 250, gold: 200 }, 50, 'mil', '⛵', { speed: { ship: 0.1 }, armor: { ship: 1 } }),
  turret: T('turret', 'Ejder Başı', 'Gemi saldırısı +3', 4, { wood: 300, gold: 350 }, 60, 'mil', '💥', { atk: { ship: 3 } }),
  // blacksmith: melee attack, ranged attack, infantry armour, cavalry armour
  dropforge: T('dropforge', 'Ergenekon Demiri', 'Piyade ve süvari saldırısı +2', 4, { gold: 400, stone: 200 }, 60, 'mil', '🔨', { atk: { infantry: 2, cavalry: 2 } }),
  cartridge: T('cartridge', 'Sadak', 'Menzilli saldırı +2', 3, { wood: 200, gold: 250 }, 50, 'mil', '📜', { atk: { ranged: 2 } }),
  minieball: T('minieball', 'Çelik Temren', 'Menzilli saldırı +2', 4, { wood: 250, gold: 350 }, 60, 'mil', '🎯', { atk: { ranged: 2 } }),
  buffcoat: T('buffcoat', 'Kalın Deri Ceket', 'Piyade zırhı +2', 3, { food: 200, stone: 200, gold: 150 }, 50, 'mil', '🥋', { armor: { infantry: 2 } }),
  helmet: T('helmet', 'Çelik Miğfer', 'Piyade zırhı +2', 4, { food: 250, stone: 250, gold: 250 }, 60, 'mil', '⛑️', { armor: { infantry: 2 } }),
  chainbarding: T('chainbarding', 'Zincirli At Zırhı', 'Süvari zırhı +1', 2, { food: 100, stone: 150, gold: 100 }, 45, 'mil', '🐎', { armor: { cavalry: 1 } }),
  cuirass: T('cuirass', 'Göğüslük', 'Süvari zırhı +2', 3, { food: 200, stone: 200, gold: 150 }, 50, 'mil', '🛡️', { armor: { cavalry: 2 } }),
  steelcuirass: T('steelcuirass', 'Çelik Göğüslük', 'Süvari zırhı +2', 4, { food: 250, stone: 250, gold: 250 }, 60, 'mil', '🛡️', { armor: { cavalry: 2 } }),
  // barracks / stable / siege workshop / academy
  forcedmarch: T('forcedmarch', 'Cebri Yürüyüş', 'Piyade hızı +%10', 4, { food: 300, gold: 300 }, 55, 'mil', '🥾', { speed: { infantry: 0.1 } }),
  warhorses: T('warhorses', 'Harp Atları', 'Süvari canı +%15', 3, { food: 250, gold: 200 }, 50, 'mil', '🐴', { hp: { cavalry: 0.15 } }),
  steelshoes: T('steelshoes', 'Çelik Nal', 'Süvari hızı +%10', 4, { food: 300, gold: 300 }, 55, 'mil', '🧲', { speed: { cavalry: 0.1 } }),
  guncarriage: T('guncarriage', 'Kuşatma Arabası', 'Kuşatma silahı hızı +%15', 3, { wood: 250, gold: 200 }, 50, 'mil', '🛞', { speed: { siege: 0.15 } }),
  steelcarriage: T('steelcarriage', 'Demir Çember', 'Kuşatma silahı canı +%20', 4, { wood: 300, gold: 300 }, 60, 'mil', '⚙️', { hp: { siege: 0.2 } }),
  mobilization: T('mobilization', 'Seferberlik', 'Tüm birlik üretimi %15 daha hızlı', 4, { food: 300, gold: 350 }, 60, 'mil', '📯', { train: 0.15 }),
  smokeless: T('smokeless', 'Zehirli Uç', 'Menzilli birlik hasarı +%15', 4, { gold: 400, stone: 150 }, 60, 'mil', '🧪', { atkMul: { ranged: 0.15 } }),
  // university / castle / temple
  bastion: T('bastion', 'Tabya', 'Sur ve kapı dayanıklılığı +%30', 3, { stone: 300, gold: 150 }, 50, 'def', '🏯', { wallhp: 0.3 }),
  concrete: T('concrete', 'Horasan Harcı', 'Bina dayanıklılığı +%20', 4, { wood: 300, stone: 300 }, 60, 'def', '🧱', { bhp: 0.2 }),
  shrapnel: T('shrapnel', 'Ateşli Oklar', 'Kule ve kale saldırısı +3', 4, { gold: 350, stone: 250 }, 60, 'def', '💣', { towerAtk: 3 }),
  casemate: T('casemate', 'Kazamat', 'Kule ve kale saldırısı +3', 4, { stone: 400, gold: 350 }, 60, 'def', '🏰', { towerAtk: 3 }),
  // barracks: final forms (owner 2026-11-24), see UNITS.bayonet / guardsman
  bayonetdrill: Object.assign(T('bayonetdrill', 'Kargı Töresi', 'Tüm Kargıcılar Kargı Başı olur (can 125, saldırı 11, zırh 3)', 4, { food: 400, gold: 300 }, 60, 'mil', '🗡️', {}), { upgrade: { from: 'spearman', to: 'bayonet' } }),
  guardregiment: Object.assign(T('guardregiment', 'Bostancı Ocağı', 'Tüm Alplar Bostancı olur (can 140, saldırı 15, zırh 4)', 4, { food: 400, gold: 400 }, 60, 'mil', '💂', {}), { upgrade: { from: 'swordsman', to: 'guardsman' } }),
  hospital: T('hospital', 'Darüşşifa', 'Tapınak ve Kam Ana iyileştirmesi +%100', 4, { gold: 350, stone: 200 }, 55, 'def', '🏥', { heal: 1 }),
});
for (const t of Object.values(TECHS)) if (t.upgrade) UNITS[t.upgrade.from].upgradedBy = t.id;
