/// Facts that do not change, kept in the app so the tools work offline.
library;

/// `symbol name mass` in atomic number order. [..] is the mass number of the
/// longest lived isotope.
const _elements =
    'H Hydrogen 1.008,He Helium 4.0026,Li Lithium 6.94,Be Beryllium 9.0122,'
    'B Boron 10.81,C Carbon 12.011,N Nitrogen 14.007,O Oxygen 15.999,'
    'F Fluorine 18.998,Ne Neon 20.180,Na Sodium 22.990,Mg Magnesium 24.305,'
    'Al Aluminium 26.982,Si Silicon 28.085,P Phosphorus 30.974,S Sulfur 32.06,'
    'Cl Chlorine 35.45,Ar Argon 39.95,K Potassium 39.098,Ca Calcium 40.078,'
    'Sc Scandium 44.956,Ti Titanium 47.867,V Vanadium 50.942,'
    'Cr Chromium 51.996,Mn Manganese 54.938,Fe Iron 55.845,Co Cobalt 58.933,'
    'Ni Nickel 58.693,Cu Copper 63.546,Zn Zinc 65.38,Ga Gallium 69.723,'
    'Ge Germanium 72.630,As Arsenic 74.922,Se Selenium 78.971,'
    'Br Bromine 79.904,Kr Krypton 83.798,Rb Rubidium 85.468,'
    'Sr Strontium 87.62,Y Yttrium 88.906,Zr Zirconium 91.224,'
    'Nb Niobium 92.906,Mo Molybdenum 95.95,Tc Technetium [97],'
    'Ru Ruthenium 101.07,Rh Rhodium 102.91,Pd Palladium 106.42,'
    'Ag Silver 107.87,Cd Cadmium 112.41,In Indium 114.82,Sn Tin 118.71,'
    'Sb Antimony 121.76,Te Tellurium 127.60,I Iodine 126.90,Xe Xenon 131.29,'
    'Cs Caesium 132.91,Ba Barium 137.33,La Lanthanum 138.91,Ce Cerium 140.12,'
    'Pr Praseodymium 140.91,Nd Neodymium 144.24,Pm Promethium [145],'
    'Sm Samarium 150.36,Eu Europium 151.96,Gd Gadolinium 157.25,'
    'Tb Terbium 158.93,Dy Dysprosium 162.50,Ho Holmium 164.93,'
    'Er Erbium 167.26,Tm Thulium 168.93,Yb Ytterbium 173.05,'
    'Lu Lutetium 174.97,Hf Hafnium 178.49,Ta Tantalum 180.95,'
    'W Tungsten 183.84,Re Rhenium 186.21,Os Osmium 190.23,Ir Iridium 192.22,'
    'Pt Platinum 195.08,Au Gold 196.97,Hg Mercury 200.59,Tl Thallium 204.38,'
    'Pb Lead 207.2,Bi Bismuth 208.98,Po Polonium [209],At Astatine [210],'
    'Rn Radon [222],Fr Francium [223],Ra Radium [226],Ac Actinium [227],'
    'Th Thorium 232.04,Pa Protactinium 231.04,U Uranium 238.03,'
    'Np Neptunium [237],Pu Plutonium [244],Am Americium [243],Cm Curium [247],'
    'Bk Berkelium [247],Cf Californium [251],Es Einsteinium [252],'
    'Fm Fermium [257],Md Mendelevium [258],No Nobelium [259],'
    'Lr Lawrencium [266],Rf Rutherfordium [267],Db Dubnium [268],'
    'Sg Seaborgium [269],Bh Bohrium [270],Hs Hassium [269],'
    'Mt Meitnerium [278],Ds Darmstadtium [281],Rg Roentgenium [282],'
    'Cn Copernicium [285],Nh Nihonium [286],Fl Flerovium [289],'
    'Mc Moscovium [290],Lv Livermorium [293],Ts Tennessine [294],'
    'Og Oganesson [294]';

/// Common valencies of the first twenty, as taught in school.
const _valency = [
  '1', '0', '1', '2', '3', '4', '3', '2', '1', '0', //
  '1', '2', '3', '4', '3, 5', '2', '1', '0', '1', '2',
];

class Element {
  const Element(this.number, this.symbol, this.name, this.mass, this.valency);

  final int number;
  final String symbol;
  final String name;
  final String mass;
  final String? valency;
}

final List<Element> elements = [
  for (final (i, row) in _elements.split(',').indexed)
    Element(
      i + 1,
      row.split(' ')[0],
      row.split(' ')[1],
      row.split(' ')[2],
      i < _valency.length ? _valency[i] : null,
    ),
];

/// By name, symbol or atomic number.
List<Element> findElements(String query) {
  final q = query.trim().toLowerCase();
  if (q.isEmpty) return elements;
  return elements
      .where(
        (e) =>
            e.name.toLowerCase().startsWith(q) ||
            e.symbol.toLowerCase() == q ||
            '${e.number}' == q,
      )
      .toList();
}

/// (subject, name, formula)
const formulas = [
  ('Maths', 'Area of a circle', 'A = πr²'),
  ('Maths', 'Circumference of a circle', 'C = 2πr'),
  ('Maths', 'Area of a triangle', 'A = ½ × base × height'),
  ('Maths', 'Area of a rectangle', 'A = length × breadth'),
  ('Maths', 'Volume of a cylinder', 'V = πr²h'),
  ('Maths', 'Volume of a cone', 'V = ⅓πr²h'),
  ('Maths', 'Volume of a sphere', 'V = ⁴⁄₃πr³'),
  ('Maths', 'Surface area of a sphere', 'A = 4πr²'),
  ('Maths', 'Pythagoras theorem', 'a² + b² = c²'),
  ('Maths', 'Quadratic formula', 'x = (−b ± √(b² − 4ac)) / 2a'),
  ('Maths', 'nth term of an arithmetic sequence', 'aₙ = a + (n − 1)d'),
  ('Maths', 'Sum of n terms', 'Sₙ = n/2 [2a + (n − 1)d]'),
  ('Maths', 'Distance between two points', 'd = √((x₂−x₁)² + (y₂−y₁)²)'),
  ('Maths', 'Slope of a line', 'm = (y₂ − y₁) / (x₂ − x₁)'),
  ('Maths', 'Square of a sum', '(a + b)² = a² + 2ab + b²'),
  ('Maths', 'Difference of squares', 'a² − b² = (a + b)(a − b)'),
  ('Maths', 'Trigonometric identity', 'sin²θ + cos²θ = 1'),
  ('Maths', 'Simple interest', 'I = PNR / 100'),
  ('Maths', 'Compound amount', 'A = P(1 + R/100)ⁿ'),
  ('Physics', 'Speed', 'v = distance / time'),
  ('Physics', 'First equation of motion', 'v = u + at'),
  ('Physics', 'Second equation of motion', 's = ut + ½at²'),
  ('Physics', 'Third equation of motion', 'v² = u² + 2as'),
  ('Physics', 'Force', 'F = ma'),
  ('Physics', 'Momentum', 'p = mv'),
  ('Physics', 'Work', 'W = Fs'),
  ('Physics', 'Kinetic energy', 'E = ½mv²'),
  ('Physics', 'Potential energy', 'E = mgh'),
  ('Physics', 'Power', 'P = W / t'),
  ('Physics', 'Density', 'ρ = mass / volume'),
  ('Physics', 'Pressure', 'P = F / A'),
  ('Physics', "Ohm's law", 'V = IR'),
  ('Physics', 'Electric power', 'P = VI'),
  ('Physics', "Joule's law of heating", 'H = I²Rt'),
  ('Physics', 'Heat', 'Q = mcθ'),
  ('Physics', 'Wave speed', 'v = fλ'),
  ('Physics', 'Mirror formula', '1/f = 1/v + 1/u'),
  ('Physics', 'Lens formula', '1/f = 1/v − 1/u'),
  ('Chemistry', 'Number of moles', 'n = mass / molar mass'),
  ('Chemistry', 'Ideal gas equation', 'PV = nRT'),
];

/// Unit name to its size in the first unit of the group.
const unitGroups = <String, Map<String, double>>{
  'Length': {
    'metre': 1,
    'kilometre': 1000,
    'centimetre': 0.01,
    'millimetre': 0.001,
    'mile': 1609.344,
    'foot': 0.3048,
    'inch': 0.0254,
  },
  'Mass': {'kilogram': 1, 'gram': 0.001, 'tonne': 1000, 'pound': 0.45359237},
  'Speed': {'m/s': 1, 'km/h': 1 / 3.6, 'mile/h': 0.44704},
  'Temperature': {'°C': 1, '°F': 1, 'K': 1},
};

double convert(double value, String group, String from, String to) {
  if (group != 'Temperature') {
    return value * unitGroups[group]![from]! / unitGroups[group]![to]!;
  }
  final celsius = switch (from) {
    '°F' => (value - 32) * 5 / 9,
    'K' => value - 273.15,
    _ => value,
  };
  return switch (to) {
    '°F' => celsius * 9 / 5 + 32,
    'K' => celsius + 273.15,
    _ => celsius,
  };
}

String gradeFor(double percent) => switch (percent) {
  >= 90 => 'A+',
  >= 80 => 'A',
  >= 70 => 'B+',
  >= 60 => 'B',
  >= 50 => 'C+',
  >= 40 => 'C',
  >= 30 => 'D+',
  _ => 'D',
};

/// Completed years, months and days from [born] to [on].
({int years, int months, int days}) ageOn(DateTime born, DateTime on) {
  var years = on.year - born.year;
  var months = on.month - born.month;
  var days = on.day - born.day;
  if (days < 0) {
    months--;
    // Days in the month before [on].
    days += DateTime.utc(on.year, on.month, 0).day;
    if (days < 0) days = 0;
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  return (years: years, months: months, days: days);
}

/// One word a day, the same for everyone.
const dailyWords = [
  'abundant', 'accurate', 'adapt', 'ambition', 'analyse', 'ancient', //
  'benefit', 'brief', 'candid', 'capable', 'cautious', 'clarify',
  'collaborate', 'compassion', 'concise', 'confident', 'conserve',
  'curious', 'decline', 'diligent', 'diverse', 'durable', 'eager',
  'efficient', 'eloquent', 'emerge', 'empathy', 'enhance', 'estimate',
  'evident', 'flexible', 'frugal', 'generous', 'genuine', 'gratitude',
  'harmony', 'humble', 'illustrate', 'impartial', 'implement', 'infer',
  'integrity', 'justify', 'keen', 'lucid', 'meticulous', 'modest',
  'notion', 'objective', 'obstacle', 'optimistic', 'persevere',
  'persuade', 'prudent', 'reliable', 'resilient', 'scarce', 'sincere',
  'thrive', 'vivid',
];

String wordFor(DateTime day) =>
    dailyWords[DateTime.utc(
          day.year,
          day.month,
          day.day,
        ).difference(DateTime.utc(2026)).inDays %
        dailyWords.length];
