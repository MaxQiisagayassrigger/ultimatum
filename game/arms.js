// game/arms.js — every hand weapon a soldier can carry, by its real name, from 1895 to today.
// The numbers follow the real weapon where the game has room for them: rounds a minute, magazine size and how long
// a reload takes are the weapon's own; damage follows the cartridge it fires; reach and steadiness follow the barrel.
// Nothing here is random: data.js turns each row into the gun the player holds and the weapon the simulation checks.

const RIFLE = { inf: 1, veh: 0.05, bld: 0.012, air: 0.5, ship: 0.02 }, SMG = { inf: 1, veh: 0.03, bld: 0.008, air: 0.4, ship: 0.01 }, MG = { inf: 1, veh: 0.07, bld: 0.015, air: 0.7, ship: 0.04 };
const SNIPE = { inf: 1, veh: 0.08, bld: 0.01, air: 0.6, ship: 0.02 }, SHOT = { inf: 1, veh: 0.03, bld: 0.01, air: 0.2, ship: 0.01 }, PISTOL = { inf: 1, veh: 0.02, bld: 0.005, air: 0.2, ship: 0.01 }, ATR = { inf: 1, veh: 0.8, bld: 0.05, air: 1, ship: 0.3 };
const HEAT = { inf: 0.75, veh: 1, bld: 0.85, air: 1, ship: 0.8 }, HEAT2 = { inf: 0.6, veh: 1.2, bld: 0.9, air: 1, ship: 0.8 }, HE = { inf: 0.95, veh: 1, bld: 1, air: 1, ship: 0.8 };
const TOP = { inf: 0.5, veh: 1.5, bld: 0.8, air: 0.6, ship: 1 }, SAM = { inf: 0.3, veh: 0.3, bld: 0.2, air: 1.3, ship: 0.2 }, FRAG = { inf: 1, veh: 0.35, bld: 0.35, air: 0, ship: 0.3 }, BOMB = { inf: 1, veh: 0.6, bld: 0.7, air: 0, ship: 0.5 };

// A family is what the weapon is; a soldier class says which families it may draw from.
// hero: damage to another player as a share of damage to troops. pose: how it is held (see fps.js).
export const FAMILIES = {
  bolt:     { name: 'Bolt-action rifles', auto: 0, snd: 'mysniper', hero: 1.12, mult: RIFLE, pose: 'gun' },
  semi:     { name: 'Self-loading rifles', auto: 0, snd: 'myrifle', hero: 0.76, mult: RIFLE, pose: 'gun' },
  ar:       { name: 'Assault and battle rifles', auto: 1, snd: 'myrifle', hero: 0.75, mult: RIFLE, pose: 'gun' },
  smg:      { name: 'Submachine guns', auto: 1, snd: 'mysmg', hero: 0.72, mult: SMG, pose: 'gun' },
  mg:       { name: 'Machine guns', auto: 1, snd: 'mylmg', hero: 0.66, mult: MG, pose: 'gun', heavy: 1 },
  sniper:   { name: 'Sniper rifles', auto: 0, snd: 'mysniper', hero: 1.05, mult: SNIPE, pose: 'sniper', scope: 1 },
  atr:      { name: 'Anti-tank and anti-materiel rifles', auto: 0, snd: 'mysniper', hero: 0.6, mult: ATR, pose: 'gun', heavy: 1 },
  shotgun:  { name: 'Shotguns', auto: 0, snd: 'myshot', hero: 0.92, mult: SHOT, pose: 'gun', pellets: 8 },
  pistol:   { name: 'Pistols', auto: 0, snd: 'mypistol', hero: 0.95, mult: PISTOL, pose: 'pistol' },
  revolver: { name: 'Revolvers', auto: 0, snd: 'mypistol', hero: 0.9, mult: PISTOL, pose: 'pistol' },
  rocket:   { name: 'Anti-tank launchers', kind: 'rocket', pose: 'launcher' },
  aa:       { name: 'Anti-aircraft missiles', kind: 'rocket', pose: 'launcher' },
  gl:       { name: 'Grenade launchers', kind: 'gl', pose: 'gun' },
  mortar:   { name: 'Mortars', kind: 'mortar', pose: 'mortar' },
  flame:    { name: 'Flamethrowers', kind: 'flame', pose: 'flamer', heavy: 1 },
};
export const FAMILY_ORDER = ['bolt', 'semi', 'ar', 'smg', 'mg', 'sniper', 'atr', 'shotgun', 'pistol', 'revolver', 'rocket', 'aa', 'gl', 'mortar', 'flame'];

// id, name, family, year adopted, where from, what it fires, damage, rounds a minute, magazine, reload (s), spread from the hip, spread aimed, kick, reach (4 m units), field of view when aimed, anything unusual
const ROWS = [
  // ---- bolt-action rifles
  ['kar98k', 'Karabiner 98k', 'bolt', 1935, 'Germany', '7.92×57 mm', 64, 58, 5, 2.7, 0.02, 0.0006, 0.022, 95, 34, { short: 'Kar98k' }],
  ['mosin', 'Mosin-Nagant 91/30', 'bolt', 1930, 'Soviet Union', '7.62×54 mm R', 64, 55, 5, 2.9, 0.02, 0.0006, 0.023, 96, 34, { short: 'Mosin' }],
  ['enfield', 'Lee-Enfield No. 4', 'bolt', 1941, 'Britain', '.303 British', 60, 78, 10, 3.3, 0.02, 0.0007, 0.021, 92, 34, { short: 'Lee-Enfield' }],
  ['springfield', 'Springfield M1903', 'bolt', 1903, 'United States', '.30-06', 64, 58, 5, 2.7, 0.02, 0.0006, 0.022, 95, 34, { short: 'M1903' }],
  ['arisaka', 'Arisaka Type 99', 'bolt', 1939, 'Japan', '7.7×58 mm', 62, 56, 5, 2.8, 0.02, 0.0006, 0.021, 94, 34, { short: 'Type 99' }],
  // ---- self-loading rifles
  ['garand', 'M1 Garand', 'semi', 1936, 'United States', '.30-06', 44, 340, 8, 1.8, 0.014, 0.0012, 0.013, 85, 42],
  ['svt40', 'SVT-40', 'semi', 1940, 'Soviet Union', '7.62×54 mm R', 43, 340, 10, 2.4, 0.015, 0.0013, 0.012, 84, 42],
  ['g43', 'Gewehr 43', 'semi', 1943, 'Germany', '7.92×57 mm', 43, 320, 10, 2.4, 0.015, 0.0013, 0.013, 84, 42],
  ['m1carbine', 'M1 Carbine', 'semi', 1942, 'United States', '.30 Carbine', 30, 430, 15, 2.0, 0.013, 0.002, 0.008, 62, 46],
  ['sks', 'SKS', 'semi', 1949, 'Soviet Union', '7.62×39 mm', 34, 380, 10, 2.6, 0.014, 0.0017, 0.01, 70, 44],
  ['m14', 'M14', 'semi', 1959, 'United States', '7.62×51 mm NATO', 44, 360, 20, 2.4, 0.014, 0.0012, 0.013, 86, 42],
  // ---- assault and battle rifles
  ['stg44', 'Sturmgewehr 44', 'ar', 1944, 'Germany', '7.92×33 mm', 31, 550, 30, 2.4, 0.012, 0.0019, 0.0062, 68, 44, { short: 'StG 44' }],
  ['ak47', 'AK-47', 'ar', 1949, 'Soviet Union', '7.62×39 mm', 34, 600, 30, 2.3, 0.013, 0.0021, 0.0076, 70, 44],
  ['ak74', 'AK-74', 'ar', 1974, 'Soviet Union', '5.45×39 mm', 29, 650, 30, 2.3, 0.012, 0.0016, 0.0054, 75, 44],
  ['m16', 'M16A1', 'ar', 1967, 'United States', '5.56×45 mm', 29, 750, 30, 2.1, 0.011, 0.0014, 0.005, 80, 43],
  ['m4', 'M4A1', 'ar', 1994, 'United States', '5.56×45 mm', 28, 850, 30, 2.0, 0.011, 0.0016, 0.0052, 74, 40],
  ['fal', 'FN FAL', 'ar', 1953, 'Belgium', '7.62×51 mm NATO', 40, 650, 20, 2.5, 0.014, 0.0016, 0.0098, 85, 43],
  ['g3', 'Heckler & Koch G3', 'ar', 1959, 'West Germany', '7.62×51 mm NATO', 40, 550, 20, 2.5, 0.014, 0.0015, 0.0092, 85, 43, { short: 'G3' }],
  ['aug', 'Steyr AUG', 'ar', 1978, 'Austria', '5.56×45 mm', 28, 700, 30, 2.5, 0.012, 0.0012, 0.005, 78, 30, { scope: 1 }],
  ['famas', 'FAMAS F1', 'ar', 1978, 'France', '5.56×45 mm', 27, 950, 25, 2.5, 0.012, 0.0017, 0.0052, 74, 43],
  ['l85', 'L85A2', 'ar', 1985, 'Britain', '5.56×45 mm', 28, 650, 30, 2.7, 0.012, 0.0011, 0.0048, 80, 27, { scope: 1 }],
  ['g36', 'Heckler & Koch G36', 'ar', 1997, 'Germany', '5.56×45 mm', 28, 750, 30, 2.2, 0.011, 0.0014, 0.005, 78, 38, { short: 'G36' }],
  ['scar', 'FN SCAR-H', 'ar', 2009, 'Belgium', '7.62×51 mm NATO', 39, 600, 20, 2.3, 0.013, 0.0014, 0.0088, 85, 40],
  ['qbz95', 'QBZ-95', 'ar', 1995, 'China', '5.8×42 mm', 28, 650, 30, 2.5, 0.012, 0.0016, 0.0052, 75, 43],
  // ---- submachine guns
  ['thompson', 'Thompson M1A1', 'smg', 1942, 'United States', '.45 ACP', 24, 700, 30, 2.2, 0.02, 0.007, 0.0046, 44, 54, { short: 'Thompson' }],
  ['mp40', 'MP 40', 'smg', 1940, 'Germany', '9×19 mm', 21, 520, 32, 2.0, 0.018, 0.006, 0.003, 46, 54],
  ['ppsh', 'PPSh-41', 'smg', 1941, 'Soviet Union', '7.62×25 mm', 19, 950, 71, 3.0, 0.024, 0.008, 0.0036, 44, 54],
  ['sten', 'Sten Mk II', 'smg', 1941, 'Britain', '9×19 mm', 20, 550, 32, 2.0, 0.02, 0.007, 0.0032, 42, 54, { short: 'Sten' }],
  ['m3', 'M3 "Grease Gun"', 'smg', 1943, 'United States', '.45 ACP', 24, 450, 30, 2.1, 0.019, 0.0065, 0.004, 42, 54, { short: 'M3' }],
  ['uzi', 'Uzi', 'smg', 1954, 'Israel', '9×19 mm', 21, 600, 32, 1.9, 0.019, 0.0065, 0.0032, 44, 54],
  ['mp5', 'Heckler & Koch MP5', 'smg', 1966, 'West Germany', '9×19 mm', 21, 800, 30, 1.9, 0.016, 0.0045, 0.003, 50, 52, { short: 'MP5' }],
  ['p90', 'FN P90', 'smg', 1990, 'Belgium', '5.7×28 mm', 20, 900, 50, 2.4, 0.017, 0.005, 0.0028, 52, 50],
  ['vector', 'KRISS Vector', 'smg', 2009, 'United States', '.45 ACP', 23, 1100, 25, 1.9, 0.017, 0.0055, 0.0026, 44, 50, { short: 'Vector' }],
  // ---- machine guns
  ['bar', 'Browning M1918A2 BAR', 'mg', 1938, 'United States', '.30-06', 37, 550, 20, 2.6, 0.019, 0.003, 0.0085, 86, 46, { short: 'BAR' }],
  ['bren', 'Bren Mk II', 'mg', 1941, 'Britain', '.303 British', 35, 520, 30, 2.8, 0.02, 0.0028, 0.007, 86, 46, { short: 'Bren' }],
  ['mg34', 'MG 34', 'mg', 1936, 'Germany', '7.92×57 mm', 33, 850, 50, 3.8, 0.024, 0.0045, 0.0052, 86, 48],
  ['mg42', 'MG 42', 'mg', 1942, 'Germany', '7.92×57 mm', 32, 1200, 100, 5.4, 0.028, 0.0055, 0.0052, 86, 48],
  ['dp28', 'DP-28', 'mg', 1928, 'Soviet Union', '7.62×54 mm R', 33, 550, 47, 4.2, 0.022, 0.004, 0.0056, 84, 48],
  ['m1919', 'Browning M1919A6', 'mg', 1943, 'United States', '.30-06', 34, 500, 100, 5.6, 0.024, 0.0042, 0.005, 88, 48, { short: 'M1919' }],
  ['m60', 'M60', 'mg', 1957, 'United States', '7.62×51 mm NATO', 34, 550, 100, 5.4, 0.023, 0.004, 0.0052, 88, 48],
  ['pkm', 'PKM', 'mg', 1969, 'Soviet Union', '7.62×54 mm R', 34, 700, 100, 5.2, 0.023, 0.0042, 0.005, 88, 48],
  ['m249', 'M249 SAW', 'mg', 1984, 'United States', '5.56×45 mm', 27, 800, 200, 6.2, 0.022, 0.004, 0.004, 82, 48, { short: 'M249' }],
  ['rpk', 'RPK', 'mg', 1961, 'Soviet Union', '7.62×39 mm', 33, 600, 75, 3.4, 0.018, 0.003, 0.0066, 76, 46, { heavy: 0 }],
  // ---- sniper rifles
  ['k98s', 'Karabiner 98k with ZF 39 scope', 'sniper', 1939, 'Germany', '7.92×57 mm', 82, 50, 5, 3.0, 0.035, 0.0001, 0.03, 115, 15, { short: 'Kar98k ZF' }],
  ['mosinpu', 'Mosin-Nagant with PU scope', 'sniper', 1942, 'Soviet Union', '7.62×54 mm R', 82, 48, 5, 3.2, 0.035, 0.0001, 0.03, 115, 16, { short: 'Mosin PU' }],
  ['m1903a4', 'Springfield M1903A4', 'sniper', 1943, 'United States', '.30-06', 82, 50, 5, 3.0, 0.035, 0.0001, 0.03, 114, 17, { short: 'M1903A4' }],
  ['enfield4t', 'Lee-Enfield No. 4 Mk I (T)', 'sniper', 1942, 'Britain', '.303 British', 78, 62, 10, 3.6, 0.035, 0.0001, 0.028, 112, 16, { short: 'No. 4 (T)' }],
  ['svd', 'Dragunov SVD', 'sniper', 1963, 'Soviet Union', '7.62×54 mm R', 70, 200, 10, 2.8, 0.03, 0.0003, 0.02, 118, 17, { short: 'SVD', hero: 0.86 }],
  ['m24', 'M24', 'sniper', 1988, 'United States', '7.62×51 mm NATO', 88, 45, 5, 3.2, 0.035, 0.00008, 0.03, 125, 12],
  ['awm', 'Accuracy International AWM', 'sniper', 1996, 'Britain', '.338 Lapua Magnum', 104, 40, 5, 3.4, 0.04, 0.00006, 0.036, 135, 10, { short: 'AWM', hero: 0.9 }],
  // ---- anti-tank and anti-materiel rifles
  ['ptrd', 'PTRD-41', 'atr', 1941, 'Soviet Union', '14.5×114 mm', 170, 30, 1, 2.3, 0.04, 0.0008, 0.05, 105, 30],
  ['boys', 'Boys anti-tank rifle', 'atr', 1937, 'Britain', '.55 Boys', 140, 45, 5, 3.4, 0.04, 0.0008, 0.045, 100, 30, { short: 'Boys' }],
  ['m82', 'Barrett M82', 'atr', 1989, 'United States', '.50 BMG', 160, 90, 10, 3.8, 0.045, 0.0002, 0.05, 135, 11, { scope: 1, pose: 'sniper', short: 'M82' }],
  // ---- shotguns (damage is for each of eight pellets)
  ['m1897', 'Winchester M1897 trench gun', 'shotgun', 1917, 'United States', '12 gauge', 12, 75, 6, 2.9, 0.04, 0.032, 0.034, 16, 58, { short: 'M1897' }],
  ['auto5', 'Browning Auto-5', 'shotgun', 1905, 'Belgium', '12 gauge', 11.5, 170, 5, 2.8, 0.042, 0.034, 0.03, 16, 58, { short: 'Auto-5' }],
  ['r870', 'Remington 870', 'shotgun', 1950, 'United States', '12 gauge', 12.5, 80, 7, 3.1, 0.038, 0.03, 0.034, 17, 58, { short: 'Rem. 870' }],
  ['spas12', 'Franchi SPAS-12', 'shotgun', 1979, 'Italy', '12 gauge', 12, 160, 8, 3.4, 0.04, 0.031, 0.03, 17, 58, { short: 'SPAS-12' }],
  ['aa12', 'AA-12', 'shotgun', 2005, 'United States', '12 gauge', 10, 300, 20, 3.4, 0.046, 0.036, 0.02, 15, 58, { auto: 1 }],
  // ---- pistols
  ['m1911', 'Colt M1911A1', 'pistol', 1926, 'United States', '.45 ACP', 22, 350, 7, 1.4, 0.012, 0.004, 0.013, 34, 60, { short: 'M1911' }],
  ['luger', 'Luger P08', 'pistol', 1908, 'Germany', '9×19 mm', 18, 350, 8, 1.4, 0.011, 0.0036, 0.01, 35, 60, { short: 'Luger' }],
  ['p38', 'Walther P38', 'pistol', 1938, 'Germany', '9×19 mm', 18, 350, 8, 1.4, 0.012, 0.004, 0.01, 35, 60],
  ['tt33', 'Tokarev TT-33', 'pistol', 1933, 'Soviet Union', '7.62×25 mm', 18, 360, 8, 1.4, 0.012, 0.004, 0.011, 36, 60, { short: 'TT-33' }],
  ['hipower', 'Browning Hi-Power', 'pistol', 1935, 'Belgium', '9×19 mm', 18, 380, 13, 1.4, 0.012, 0.004, 0.01, 35, 60, { short: 'Hi-Power' }],
  ['makarov', 'Makarov PM', 'pistol', 1951, 'Soviet Union', '9×18 mm', 16, 360, 8, 1.3, 0.013, 0.0045, 0.009, 30, 60, { short: 'Makarov' }],
  ['m9', 'Beretta M9', 'pistol', 1985, 'Italy', '9×19 mm', 18, 400, 15, 1.4, 0.012, 0.004, 0.01, 35, 60],
  ['glock17', 'Glock 17', 'pistol', 1982, 'Austria', '9×19 mm', 18, 420, 17, 1.25, 0.012, 0.004, 0.01, 35, 60],
  ['deagle', 'Desert Eagle', 'pistol', 1983, 'Israel', '.50 Action Express', 44, 200, 7, 1.7, 0.016, 0.005, 0.03, 40, 58, { short: 'Desert Eagle' }],
  // ---- revolvers
  ['webley', 'Webley Mk VI', 'revolver', 1915, 'Britain', '.455 Webley', 34, 150, 6, 2.3, 0.014, 0.004, 0.02, 38, 58, { short: 'Webley' }],
  ['nagant', 'Nagant M1895', 'revolver', 1895, 'Russia', '7.62×38 mm R', 26, 140, 7, 3.2, 0.013, 0.004, 0.014, 36, 58, { short: 'Nagant' }],
  ['sw29', 'Smith & Wesson Model 29', 'revolver', 1955, 'United States', '.44 Magnum', 46, 120, 6, 2.6, 0.016, 0.004, 0.034, 42, 58, { short: 'S&W 29' }],
  ['python', 'Colt Python', 'revolver', 1955, 'United States', '.357 Magnum', 38, 150, 6, 2.5, 0.014, 0.0038, 0.024, 40, 58, { short: 'Python' }],
  // ---- anti-tank launchers (damage is the warhead; aoe its burst in 4 m units; speed in m/s; drop is how fast the round falls)
  ['bazooka', 'M1 Bazooka', 'rocket', 1942, 'United States', '60 mm rocket', 380, 0, 1, 2.7, 0, 0, 0, 0, 56, { aoe: 2.3, speed: 62, drop: 3, mult: HEAT, short: 'Bazooka' }],
  ['pzschreck', 'Panzerschreck', 'rocket', 1943, 'Germany', '88 mm rocket', 500, 0, 1, 3.3, 0, 0, 0, 0, 56, { aoe: 2.4, speed: 58, drop: 3.5, size: 1.45, mult: HEAT, short: 'Pz.schreck' }],
  ['faust', 'Panzerfaust 60', 'rocket', 1943, 'Germany', '149 mm warhead', 600, 0, 1, 3.0, 0, 0, 0, 0, 56, { aoe: 2.2, speed: 46, drop: 9, size: 1.5, mult: HEAT2, pose: 'faust', short: 'Panzerfaust' }],
  ['piat', 'PIAT', 'rocket', 1943, 'Britain', '83 mm bomb', 430, 0, 1, 3.0, 0, 0, 0, 0, 56, { aoe: 2.2, speed: 40, drop: 11, mult: HEAT }],
  ['rpg7', 'RPG-7', 'rocket', 1961, 'Soviet Union', '85 mm PG-7V', 560, 0, 1, 2.9, 0, 0, 0, 0, 56, { aoe: 2.4, speed: 80, drop: 2, size: 1.45, mult: HEAT }],
  ['law', 'M72 LAW', 'rocket', 1963, 'United States', '66 mm rocket', 420, 0, 1, 2.2, 0, 0, 0, 0, 56, { aoe: 2.1, speed: 82, drop: 2, mult: HEAT }],
  ['gustaf', 'Carl Gustaf M2', 'rocket', 1964, 'Sweden', '84 mm shell', 520, 0, 1, 3.1, 0, 0, 0, 0, 56, { aoe: 2.9, speed: 86, drop: 1.5, size: 1.5, mult: HE, short: 'Carl Gustaf' }],
  ['at4', 'AT4', 'rocket', 1987, 'Sweden', '84 mm', 600, 0, 1, 2.6, 0, 0, 0, 0, 56, { aoe: 2.3, speed: 92, drop: 1.2, size: 1.45, mult: HEAT2 }],
  ['javelin', 'FGM-148 Javelin', 'rocket', 1996, 'United States', '127 mm guided missile', 900, 0, 1, 4.4, 0, 0, 0, 0, 40, { aoe: 2.4, speed: 62, homing: 'veh', size: 1.7, mult: TOP, short: 'Javelin' }],
  // ---- anti-aircraft missiles: they follow an aircraft that is near the crosshair when fired
  ['stinger', 'FIM-92 Stinger', 'aa', 1981, 'United States', '70 mm guided missile', 520, 0, 1, 3.4, 0, 0, 0, 0, 40, { aoe: 3.2, speed: 100, homing: 'air', mult: SAM, short: 'Stinger' }],
  ['strela', '9K32 Strela-2', 'aa', 1968, 'Soviet Union', '72 mm guided missile', 440, 0, 1, 3.2, 0, 0, 0, 0, 44, { aoe: 3.0, speed: 88, homing: 'air', mult: SAM, short: 'Strela-2' }],
  // ---- grenade launchers
  ['m79', 'M79', 'gl', 1961, 'United States', '40×46 mm grenade', 170, 0, 1, 1.7, 0, 0, 0, 0, 60, { aoe: 2.4, mult: FRAG, mdl: 'gl', pose: 'gl' }],
  ['mgl', 'Milkor MGL', 'gl', 1983, 'South Africa', '40×46 mm grenade', 170, 120, 6, 4.6, 0, 0, 0, 0, 56, { aoe: 2.4, mult: FRAG, short: 'MGL' }],
  // ---- mortars
  ['m2mortar', 'M2 60 mm mortar', 'mortar', 1940, 'United States', '60 mm bomb', 240, 0, 1, 2.0, 0, 0, 0, 0, 62, { aoe: 2.8, mult: BOMB, mdl: 'mortar', short: 'M2 mortar' }],
  ['gr36', 'Granatwerfer 36', 'mortar', 1936, 'Germany', '50 mm bomb', 190, 0, 1, 1.5, 0, 0, 0, 0, 62, { aoe: 2.4, mult: BOMB, mdl: 'mortar', short: 'GrW 36' }],
  // ---- flamethrowers (the magazine is seconds of fuel × 10)
  ['m2flame', 'M2 flamethrower', 'flame', 1943, 'United States', 'thickened fuel', 34, 300, 100, 3.6, 0, 0, 0, 0, 62, { mdl: 'flamer', short: 'M2 flame' }],
  ['fmw35', 'Flammenwerfer 35', 'flame', 1935, 'Germany', 'fuel oil', 34, 300, 120, 4.4, 0, 0, 0, 0, 62, { mdl: 'flamer', short: 'FmW 35' }],
];

export const ARMS = ROWS.map(r => Object.assign({ id: r[0], name: r[1], fam: r[2], year: r[3], from: r[4], cal: r[5], dmg: r[6], rpm: r[7], mag: r[8], reload: r[9], hip: r[10], ads: r[11], kick: r[12], reach: r[13], fov: r[14] }, r[15] || {}));
