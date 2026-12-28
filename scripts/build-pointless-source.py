#!/usr/bin/env python3
"""Build the closed factual Pointless category source used by build-pointless-bank.mjs."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

EUROPE = [
    ("Albania", ["Albania"], "Albania"),
    ("Andorra", ["Andorra"], "Andorra"),
    ("Austria", ["Austria"], "Austria"),
    ("Belarus", ["Belarus", "Byelorussia"], "Belarus"),
    ("Belgium", ["Belgium"], "Belgium"),
    ("Bosnia and Herzegovina", ["Bosnia", "Bosnia Herzegovina", "Bosnia-Herzegovina"], "Bosnia and Herzegovina"),
    ("Bulgaria", ["Bulgaria"], "Bulgaria"),
    ("Croatia", ["Croatia"], "Croatia"),
    ("Cyprus", ["Cyprus"], "Cyprus"),
    ("Czech Republic", ["Czechia", "Czech"], "Czech Republic"),
    ("Denmark", ["Denmark"], "Denmark"),
    ("Estonia", ["Estonia"], "Estonia"),
    ("Finland", ["Finland"], "Finland"),
    ("France", ["France"], "France"),
    ("Germany", ["Germany", "Deutschland"], "Germany"),
    ("Greece", ["Greece", "Hellas"], "Greece"),
    ("Hungary", ["Hungary"], "Hungary"),
    ("Iceland", ["Iceland"], "Iceland"),
    ("Ireland", ["Ireland", "Republic of Ireland", "Eire"], "Republic of Ireland"),
    ("Italy", ["Italy"], "Italy"),
    ("Latvia", ["Latvia"], "Latvia"),
    ("Liechtenstein", ["Liechtenstein"], "Liechtenstein"),
    ("Lithuania", ["Lithuania"], "Lithuania"),
    ("Luxembourg", ["Luxemburg"], "Luxembourg"),
    ("Malta", ["Malta"], "Malta"),
    ("Moldova", ["Moldova"], "Moldova"),
    ("Monaco", ["Monaco"], "Monaco"),
    ("Montenegro", ["Montenegro"], "Montenegro"),
    ("Netherlands", ["Holland", "The Netherlands"], "Netherlands"),
    ("North Macedonia", ["Macedonia", "FYROM"], "North Macedonia"),
    ("Norway", ["Norway"], "Norway"),
    ("Poland", ["Poland"], "Poland"),
    ("Portugal", ["Portugal"], "Portugal"),
    ("Romania", ["Romania"], "Romania"),
    ("Russia", ["Russia", "Russian Federation"], "Russia"),
    ("San Marino", ["San Marino"], "San Marino"),
    ("Serbia", ["Serbia"], "Serbia"),
    ("Slovakia", ["Slovakia"], "Slovakia"),
    ("Slovenia", ["Slovenia"], "Slovenia"),
    ("Spain", ["Spain"], "Spain"),
    ("Sweden", ["Sweden"], "Sweden"),
    ("Switzerland", ["Switzerland"], "Switzerland"),
    ("Turkey", ["Turkey", "Turkiye", "Türkiye"], "Turkey"),
    ("Ukraine", ["Ukraine"], "Ukraine"),
    ("United Kingdom", ["UK", "Britain", "Great Britain", "United Kingdom of Great Britain and Northern Ireland"], "United Kingdom"),
    ("Vatican City", ["Vatican", "Holy See"], "Vatican City"),
]

AFRICA = [
    ("Algeria", "Algeria"), ("Angola", "Angola"), ("Benin", "Benin"), ("Botswana", "Botswana"),
    ("Burkina Faso", "Burkina Faso"), ("Burundi", "Burundi"), ("Cabo Verde", "Cape Verde"),
    ("Cameroon", "Cameroon"), ("Central African Republic", "Central African Republic"), ("Chad", "Chad"),
    ("Comoros", "Comoros"), ("Congo", "Republic of the Congo"), ("DR Congo", "Democratic Republic of the Congo"),
    ("Djibouti", "Djibouti"), ("Egypt", "Egypt"), ("Equatorial Guinea", "Equatorial Guinea"),
    ("Eritrea", "Eritrea"), ("Eswatini", "Eswatini"), ("Ethiopia", "Ethiopia"), ("Gabon", "Gabon"),
    ("Gambia", "The Gambia"), ("Ghana", "Ghana"), ("Guinea", "Guinea"), ("Guinea-Bissau", "Guinea-Bissau"),
    ("Ivory Coast", "Ivory Coast"), ("Kenya", "Kenya"), ("Lesotho", "Lesotho"), ("Liberia", "Liberia"),
    ("Libya", "Libya"), ("Madagascar", "Madagascar"), ("Malawi", "Malawi"), ("Mali", "Mali"),
    ("Mauritania", "Mauritania"), ("Mauritius", "Mauritius"), ("Morocco", "Morocco"), ("Mozambique", "Mozambique"),
    ("Namibia", "Namibia"), ("Niger", "Niger"), ("Nigeria", "Nigeria"), ("Rwanda", "Rwanda"),
    ("Sao Tome and Principe", "Sao Tome and Principe"), ("Senegal", "Senegal"), ("Seychelles", "Seychelles"),
    ("Sierra Leone", "Sierra Leone"), ("Somalia", "Somalia"), ("South Africa", "South Africa"),
    ("South Sudan", "South Sudan"), ("Sudan", "Sudan"), ("Tanzania", "Tanzania"), ("Togo", "Togo"),
    ("Tunisia", "Tunisia"), ("Uganda", "Uganda"), ("Zambia", "Zambia"), ("Zimbabwe", "Zimbabwe"),
]

SOUTH_AMERICA = [
    ("Argentina", "Argentina"), ("Bolivia", "Bolivia"), ("Brazil", "Brazil"), ("Chile", "Chile"),
    ("Colombia", "Colombia"), ("Ecuador", "Ecuador"), ("Guyana", "Guyana"), ("Paraguay", "Paraguay"),
    ("Peru", "Peru"), ("Suriname", "Suriname"), ("Uruguay", "Uruguay"), ("Venezuela", "Venezuela"),
]

ASIA = [
    ("Afghanistan", "Afghanistan"), ("Armenia", "Armenia"), ("Azerbaijan", "Azerbaijan"), ("Bahrain", "Bahrain"),
    ("Bangladesh", "Bangladesh"), ("Bhutan", "Bhutan"), ("Brunei", "Brunei"), ("Cambodia", "Cambodia"),
    ("China", "China"), ("Georgia", "Georgia (country)"), ("India", "India"), ("Indonesia", "Indonesia"),
    ("Iran", "Iran"), ("Iraq", "Iraq"), ("Israel", "Israel"), ("Japan", "Japan"), ("Jordan", "Jordan"),
    ("Kazakhstan", "Kazakhstan"), ("Kuwait", "Kuwait"), ("Kyrgyzstan", "Kyrgyzstan"), ("Laos", "Laos"),
    ("Lebanon", "Lebanon"), ("Malaysia", "Malaysia"), ("Maldives", "Maldives"), ("Mongolia", "Mongolia"),
    ("Myanmar", "Myanmar"), ("Nepal", "Nepal"), ("North Korea", "North Korea"), ("Oman", "Oman"),
    ("Pakistan", "Pakistan"), ("Philippines", "Philippines"), ("Qatar", "Qatar"), ("Saudi Arabia", "Saudi Arabia"),
    ("Singapore", "Singapore"), ("South Korea", "South Korea"), ("Sri Lanka", "Sri Lanka"), ("Syria", "Syria"),
    ("Taiwan", "Taiwan"), ("Tajikistan", "Tajikistan"), ("Thailand", "Thailand"), ("Timor-Leste", "East Timor"),
    ("Turkmenistan", "Turkmenistan"), ("United Arab Emirates", "United Arab Emirates"), ("Uzbekistan", "Uzbekistan"),
    ("Vietnam", "Vietnam"), ("Yemen", "Yemen"),
]

NORTH_AMERICA = [
    ("Antigua and Barbuda", "Antigua and Barbuda"), ("Bahamas", "The Bahamas"), ("Barbados", "Barbados"),
    ("Belize", "Belize"), ("Canada", "Canada"), ("Costa Rica", "Costa Rica"), ("Cuba", "Cuba"),
    ("Dominica", "Dominica"), ("Dominican Republic", "Dominican Republic"), ("El Salvador", "El Salvador"),
    ("Grenada", "Grenada"), ("Guatemala", "Guatemala"), ("Haiti", "Haiti"), ("Honduras", "Honduras"),
    ("Jamaica", "Jamaica"), ("Mexico", "Mexico"), ("Nicaragua", "Nicaragua"), ("Panama", "Panama"),
    ("Saint Kitts and Nevis", "Saint Kitts and Nevis"), ("Saint Lucia", "Saint Lucia"),
    ("Saint Vincent and the Grenadines", "Saint Vincent and the Grenadines"),
    ("Trinidad and Tobago", "Trinidad and Tobago"),
    ("United States", "United States"),
]

WORLD_COUNTRY_ALIASES = {
    "United States": ["USA", "US", "United States of America", "America"],
    "United Kingdom": ["UK", "Britain", "Great Britain"],
    "Czech Republic": ["Czechia"],
    "Netherlands": ["Holland"],
    "Ivory Coast": ["Cote dIvoire", "Côte d'Ivoire"],
    "DR Congo": ["Democratic Republic of the Congo", "Congo-Kinshasa", "DRC"],
    "Congo": ["Republic of the Congo", "Congo-Brazzaville"],
    "Cabo Verde": ["Cape Verde"],
    "Eswatini": ["Swaziland"],
    "Myanmar": ["Burma"],
    "East Timor": ["Timor-Leste"],
    "South Korea": ["Korea", "Republic of Korea"],
    "North Korea": ["DPRK"],
    "UAE": ["United Arab Emirates"],
    "United Arab Emirates": ["UAE"],
    "Gambia": ["The Gambia"],
    "Bahamas": ["The Bahamas"],
    "Vatican City": ["Vatican", "Holy See"],
    "Russia": ["Russian Federation"],
    "Turkey": ["Turkiye"],
    "Ireland": ["Republic of Ireland", "Eire"],
}

US_STATES = [
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
    "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky",
    "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
    "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico",
    "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania",
    "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont",
    "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
]

ELEMENTS = [
    "Hydrogen", "Helium", "Lithium", "Beryllium", "Boron", "Carbon", "Nitrogen", "Oxygen", "Fluorine",
    "Neon", "Sodium", "Magnesium", "Aluminium", "Silicon", "Phosphorus", "Sulfur", "Chlorine", "Argon",
    "Potassium", "Calcium", "Scandium", "Titanium", "Vanadium", "Chromium", "Manganese", "Iron",
    "Cobalt", "Nickel", "Copper", "Zinc", "Gallium", "Germanium", "Arsenic", "Selenium", "Bromine",
    "Krypton", "Rubidium", "Strontium", "Yttrium", "Zirconium", "Niobium", "Molybdenum", "Technetium",
    "Ruthenium", "Rhodium", "Palladium", "Silver", "Cadmium", "Indium", "Tin", "Antimony", "Tellurium",
    "Iodine", "Xenon", "Caesium", "Barium", "Lanthanum", "Cerium", "Praseodymium", "Neodymium",
    "Promethium", "Samarium", "Europium", "Gadolinium", "Terbium", "Dysprosium", "Holmium", "Erbium",
    "Thulium", "Ytterbium", "Lutetium", "Hafnium", "Tantalum", "Tungsten", "Rhenium", "Osmium",
    "Iridium", "Platinum", "Gold", "Mercury", "Thallium", "Lead", "Bismuth", "Polonium", "Astatine",
    "Radon", "Francium", "Radium", "Actinium", "Thorium", "Protactinium", "Uranium", "Neptunium",
    "Plutonium", "Americium", "Curium", "Berkelium", "Californium", "Einsteinium", "Fermium",
    "Mendelevium", "Nobelium", "Lawrencium", "Rutherfordium", "Dubnium", "Seaborgium", "Bohrium",
    "Hassium", "Meitnerium", "Darmstadtium", "Roentgenium", "Copernicium", "Nihonium", "Flerovium",
    "Moscovium", "Livermorium", "Tennessine", "Oganesson",
]

ELEMENT_ALIASES = {
    "Aluminium": ["Aluminum"],
    "Sulfur": ["Sulphur"],
    "Caesium": ["Cesium"],
}

NOBLE = ["Helium", "Neon", "Argon", "Krypton", "Xenon", "Radon", "Oganesson"]
ALKALI = ["Lithium", "Sodium", "Potassium", "Rubidium", "Caesium", "Francium"]
PLANETS = ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]
MOONS = [
    ("Moon", ["Luna", "Earth's Moon"], "Moon"),
    ("Phobos", ["Phobos"], "Phobos (moon)"),
    ("Deimos", ["Deimos"], "Deimos (moon)"),
    ("Io", ["Io"], "Io (moon)"),
    ("Europa", ["Europa"], "Europa (moon)"),
    ("Ganymede", ["Ganymede"], "Ganymede (moon)"),
    ("Callisto", ["Callisto"], "Callisto (moon)"),
    ("Titan", ["Titan"], "Titan (moon)"),
    ("Enceladus", ["Enceladus"], "Enceladus"),
    ("Rhea", ["Rhea"], "Rhea (moon)"),
    ("Iapetus", ["Iapetus"], "Iapetus (moon)"),
    ("Dione", ["Dione"], "Dione (moon)"),
    ("Tethys", ["Tethys"], "Tethys (moon)"),
    ("Mimas", ["Mimas"], "Mimas (moon)"),
    ("Titania", ["Titania"], "Titania (moon)"),
    ("Oberon", ["Oberon"], "Oberon (moon)"),
    ("Umbriel", ["Umbriel"], "Umbriel (moon)"),
    ("Ariel", ["Ariel"], "Ariel (moon)"),
    ("Miranda", ["Miranda"], "Miranda (moon)"),
    ("Triton", ["Triton"], "Triton (moon)"),
    ("Charon", ["Charon"], "Charon (moon)"),
]

CENTRAL = [
    ("West Ruislip", "West Ruislip station"), ("Ruislip Gardens", "Ruislip Gardens tube station"),
    ("South Ruislip", "South Ruislip station"), ("Northolt", "Northolt tube station"),
    ("Greenford", "Greenford tube station"), ("Perivale", "Perivale tube station"),
    ("Hanger Lane", "Hanger Lane tube station"), ("North Acton", "North Acton tube station"),
    ("West Acton", "West Acton tube station"), ("Ealing Broadway", "Ealing Broadway station"),
    ("East Acton", "East Acton tube station"), ("White City", "White City tube station"),
    ("Shepherd's Bush", "Shepherd's Bush tube station"), ("Holland Park", "Holland Park tube station"),
    ("Notting Hill Gate", "Notting Hill Gate tube station"), ("Queensway", "Queensway tube station"),
    ("Lancaster Gate", "Lancaster Gate tube station"), ("Marble Arch", "Marble Arch tube station"),
    ("Bond Street", "Bond Street tube station"), ("Oxford Circus", "Oxford Circus tube station"),
    ("Tottenham Court Road", "Tottenham Court Road tube station"), ("Holborn", "Holborn tube station"),
    ("Chancery Lane", "Chancery Lane tube station"), ("St Paul's", "St Paul's tube station"),
    ("Bank", "Bank–Monument station"), ("Liverpool Street", "Liverpool Street station"),
    ("Bethnal Green", "Bethnal Green tube station"), ("Mile End", "Mile End tube station"),
    ("Stratford", "Stratford station"), ("Leyton", "Leyton tube station"),
    ("Leytonstone", "Leytonstone tube station"), ("Wanstead", "Wanstead tube station"),
    ("Redbridge", "Redbridge tube station"), ("Gants Hill", "Gants Hill tube station"),
    ("Newbury Park", "Newbury Park tube station"), ("Barkingside", "Barkingside tube station"),
    ("Fairlop", "Fairlop tube station"), ("Hainault", "Hainault tube station"),
    ("Grange Hill", "Grange Hill tube station"), ("Chigwell", "Chigwell tube station"),
    ("Roding Valley", "Roding Valley tube station"), ("Snaresbrook", "Snaresbrook tube station"),
    ("South Woodford", "South Woodford tube station"), ("Woodford", "Woodford tube station"),
    ("Buckhurst Hill", "Buckhurst Hill tube station"), ("Loughton", "Loughton tube station"),
    ("Debden", "Debden tube station"), ("Theydon Bois", "Theydon Bois tube station"),
    ("Epping", "Epping tube station"),
]

PICCADILLY = [
    ("Uxbridge", "Uxbridge tube station"), ("Hillingdon", "Hillingdon tube station"),
    ("Ickenham", "Ickenham tube station"), ("Ruislip", "Ruislip tube station"),
    ("Ruislip Manor", "Ruislip Manor tube station"), ("Eastcote", "Eastcote tube station"),
    ("Rayners Lane", "Rayners Lane tube station"), ("South Harrow", "South Harrow tube station"),
    ("Sudbury Hill", "Sudbury Hill tube station"), ("Sudbury Town", "Sudbury Town tube station"),
    ("Alperton", "Alperton tube station"), ("Park Royal", "Park Royal tube station"),
    ("North Ealing", "North Ealing tube station"), ("Ealing Common", "Ealing Common tube station"),
    ("Heathrow Terminal 5", "Heathrow Terminal 5 station"), ("Heathrow Terminal 4", "Heathrow Terminal 4 tube station"),
    ("Heathrow Terminals 2 and 3", "Heathrow Terminals 2 & 3 tube station"),
    ("Hatton Cross", "Hatton Cross tube station"), ("Hounslow West", "Hounslow West tube station"),
    ("Hounslow Central", "Hounslow Central tube station"), ("Hounslow East", "Hounslow East tube station"),
    ("Osterley", "Osterley tube station"), ("Boston Manor", "Boston Manor tube station"),
    ("Northfields", "Northfields tube station"), ("South Ealing", "South Ealing tube station"),
    ("Acton Town", "Acton Town tube station"), ("Hammersmith", "Hammersmith tube station (District and Piccadilly lines)"),
    ("Barons Court", "Barons Court tube station"), ("Earl's Court", "Earl's Court tube station"),
    ("Gloucester Road", "Gloucester Road tube station"), ("South Kensington", "South Kensington tube station"),
    ("Knightsbridge", "Knightsbridge tube station"), ("Hyde Park Corner", "Hyde Park Corner tube station"),
    ("Green Park", "Green Park tube station"), ("Piccadilly Circus", "Piccadilly Circus tube station"),
    ("Leicester Square", "Leicester Square tube station"), ("Covent Garden", "Covent Garden tube station"),
    ("Holborn", "Holborn tube station"), ("Russell Square", "Russell Square tube station"),
    ("King's Cross St Pancras", "King's Cross St Pancras tube station"),
    ("Caledonian Road", "Caledonian Road tube station"), ("Holloway Road", "Holloway Road tube station"),
    ("Arsenal", "Arsenal tube station"), ("Finsbury Park", "Finsbury Park station"),
    ("Manor House", "Manor House tube station"), ("Turnpike Lane", "Turnpike Lane tube station"),
    ("Wood Green", "Wood Green tube station"), ("Bounds Green", "Bounds Green tube station"),
    ("Arnos Grove", "Arnos Grove tube station"), ("Southgate", "Southgate tube station"),
    ("Oakwood", "Oakwood tube station"), ("Cockfosters", "Cockfosters tube station"),
]

VICTORIA = [
    ("Walthamstow Central", "Walthamstow Central station"), ("Blackhorse Road", "Blackhorse Road station"),
    ("Tottenham Hale", "Tottenham Hale station"), ("Seven Sisters", "Seven Sisters station"),
    ("Finsbury Park", "Finsbury Park station"), ("Highbury & Islington", "Highbury & Islington station"),
    ("King's Cross St Pancras", "King's Cross St Pancras tube station"), ("Euston", "Euston tube station"),
    ("Warren Street", "Warren Street tube station"), ("Oxford Circus", "Oxford Circus tube station"),
    ("Green Park", "Green Park tube station"), ("Victoria", "London Victoria station"),
    ("Pimlico", "Pimlico tube station"), ("Vauxhall", "Vauxhall station"),
    ("Stockwell", "Stockwell tube station"), ("Brixton", "Brixton tube station"),
]

PREMIER = [
    ("AFC Bournemouth", ["Bournemouth"], "AFC Bournemouth"),
    ("Arsenal", ["Arsenal", "The Arsenal"], "Arsenal F.C."),
    ("Aston Villa", ["Villa"], "Aston Villa F.C."),
    ("Brentford", ["Brentford"], "Brentford F.C."),
    ("Brighton & Hove Albion", ["Brighton", "Brighton and Hove Albion"], "Brighton & Hove Albion F.C."),
    ("Chelsea", ["Chelsea"], "Chelsea F.C."),
    ("Coventry City", ["Coventry"], "Coventry City F.C."),
    ("Crystal Palace", ["Palace"], "Crystal Palace F.C."),
    ("Everton", ["Everton"], "Everton F.C."),
    ("Fulham", ["Fulham"], "Fulham F.C."),
    ("Hull City", ["Hull"], "Hull City A.F.C."),
    ("Ipswich Town", ["Ipswich"], "Ipswich Town F.C."),
    ("Leeds United", ["Leeds"], "Leeds United F.C."),
    ("Liverpool", ["Liverpool", "LFC"], "Liverpool F.C."),
    ("Manchester City", ["Man City", "City"], "Manchester City F.C."),
    ("Manchester United", ["Man United", "Man Utd", "United"], "Manchester United F.C."),
    ("Newcastle United", ["Newcastle", "Magpies"], "Newcastle United F.C."),
    ("Nottingham Forest", ["Forest", "Nottm Forest"], "Nottingham Forest F.C."),
    ("Sunderland", ["Sunderland"], "Sunderland A.F.C."),
    ("Tottenham Hotspur", ["Tottenham", "Spurs"], "Tottenham Hotspur F.C."),
]

PREMIER_DECOYS = [
    "West Ham United", "Wolverhampton Wanderers", "Burnley", "Southampton", "Leicester City",
    "Watford", "Norwich City", "Sheffield United", "Luton Town", "Middlesbrough",
]

CAPITALS = [
    ("Kabul", "Afghanistan"), ("Tirana", "Albania"), ("Algiers", "Algeria"), ("Andorra la Vella", "Andorra"),
    ("Luanda", "Angola"), ("Buenos Aires", "Argentina"), ("Yerevan", "Armenia"), ("Canberra", "Australia"),
    ("Vienna", "Austria"), ("Baku", "Azerbaijan"), ("Nassau", "Bahamas"), ("Manama", "Bahrain"),
    ("Dhaka", "Bangladesh"), ("Bridgetown", "Barbados"), ("Minsk", "Belarus"), ("Brussels", "Belgium"),
    ("Belmopan", "Belize"), ("Porto-Novo", "Benin"), ("Thimphu", "Bhutan"), ("Sucre", "Bolivia"),
    ("Sarajevo", "Bosnia and Herzegovina"), ("Gaborone", "Botswana"), ("Brasilia", "Brasília"),
    ("Bandar Seri Begawan", "Brunei"), ("Sofia", "Bulgaria"), ("Ouagadougou", "Burkina Faso"),
    ("Gitega", "Burundi"), ("Phnom Penh", "Cambodia"), ("Yaounde", "Cameroon"), ("Ottawa", "Canada"),
    ("Praia", "Cape Verde"), ("Bangui", "Central African Republic"), ("N'Djamena", "Chad"),
    ("Santiago", "Chile"), ("Beijing", "China"), ("Bogota", "Colombia"), ("Moroni", "Comoros"),
    ("Kinshasa", "Democratic Republic of the Congo"), ("Brazzaville", "Republic of the Congo"),
    ("San Jose", "Costa Rica"), ("Zagreb", "Croatia"), ("Havana", "Cuba"), ("Nicosia", "Cyprus"),
    ("Prague", "Czech Republic"), ("Copenhagen", "Denmark"), ("Djibouti", "Djibouti"),
    ("Roseau", "Dominica"), ("Santo Domingo", "Dominican Republic"), ("Quito", "Ecuador"),
    ("Cairo", "Egypt"), ("San Salvador", "El Salvador"), ("Malabo", "Equatorial Guinea"),
    ("Asmara", "Eritrea"), ("Tallinn", "Estonia"), ("Mbabane", "Eswatini"), ("Addis Ababa", "Ethiopia"),
    ("Suva", "Fiji"), ("Helsinki", "Finland"), ("Paris", "France"), ("Libreville", "Gabon"),
    ("Banjul", "The Gambia"), ("Tbilisi", "Georgia (country)"), ("Berlin", "Germany"), ("Accra", "Ghana"),
    ("Athens", "Greece"), ("St George's", "Grenada"), ("Guatemala City", "Guatemala"), ("Conakry", "Guinea"),
    ("Bissau", "Guinea-Bissau"), ("Georgetown", "Guyana"), ("Port-au-Prince", "Haiti"),
    ("Tegucigalpa", "Honduras"), ("Budapest", "Hungary"), ("Reykjavik", "Iceland"), ("New Delhi", "India"),
    ("Jakarta", "Indonesia"), ("Tehran", "Iran"), ("Baghdad", "Iraq"), ("Dublin", "Republic of Ireland"),
    ("Jerusalem", "Jerusalem"), ("Rome", "Italy"), ("Yamoussoukro", "Ivory Coast"), ("Kingston", "Jamaica"),
    ("Tokyo", "Japan"), ("Amman", "Jordan"), ("Astana", "Kazakhstan"), ("Nairobi", "Kenya"),
    ("Tarawa", "Kiribati"), ("Pristina", "Kosovo"), ("Kuwait City", "Kuwait"), ("Bishkek", "Kyrgyzstan"),
    ("Vientiane", "Laos"), ("Riga", "Latvia"), ("Beirut", "Lebanon"), ("Maseru", "Lesotho"),
    ("Monrovia", "Liberia"), ("Tripoli", "Libya"), ("Vaduz", "Liechtenstein"), ("Vilnius", "Lithuania"),
    ("Luxembourg", "Luxembourg"), ("Antananarivo", "Madagascar"), ("Lilongwe", "Malawi"),
    ("Kuala Lumpur", "Malaysia"), ("Male", "Maldives"), ("Bamako", "Mali"), ("Valletta", "Malta"),
    ("Majuro", "Marshall Islands"), ("Nouakchott", "Mauritania"), ("Port Louis", "Mauritius"),
    ("Mexico City", "Mexico"), ("Palikir", "Federated States of Micronesia"), ("Chisinau", "Moldova"),
    ("Monaco", "Monaco"), ("Ulaanbaatar", "Mongolia"), ("Podgorica", "Montenegro"), ("Rabat", "Morocco"),
    ("Maputo", "Mozambique"), ("Naypyidaw", "Myanmar"), ("Windhoek", "Namibia"), ("Yaren", "Nauru"),
    ("Kathmandu", "Nepal"), ("Amsterdam", "Netherlands"), ("Wellington", "New Zealand"),
    ("Managua", "Nicaragua"), ("Niamey", "Niger"), ("Abuja", "Nigeria"), ("Pyongyang", "North Korea"),
    ("Skopje", "North Macedonia"), ("Oslo", "Norway"), ("Muscat", "Oman"), ("Islamabad", "Pakistan"),
    ("Ngerulmud", "Palau"), ("Panama City", "Panama"), ("Port Moresby", "Papua New Guinea"),
    ("Asuncion", "Paraguay"), ("Lima", "Peru"), ("Manila", "Philippines"), ("Warsaw", "Poland"),
    ("Lisbon", "Portugal"), ("Doha", "Qatar"), ("Bucharest", "Romania"), ("Moscow", "Russia"),
    ("Kigali", "Rwanda"), ("Basseterre", "Saint Kitts and Nevis"), ("Castries", "Saint Lucia"),
    ("Kingstown", "Saint Vincent and the Grenadines"), ("Apia", "Samoa"), ("San Marino", "San Marino"),
    ("Sao Tome", "São Tomé"), ("Riyadh", "Saudi Arabia"), ("Dakar", "Senegal"), ("Belgrade", "Serbia"),
    ("Victoria", "Seychelles"), ("Freetown", "Sierra Leone"), ("Singapore", "Singapore"),
    ("Bratislava", "Slovakia"), ("Ljubljana", "Slovenia"), ("Honiara", "Solomon Islands"),
    ("Mogadishu", "Somalia"), ("Pretoria", "South Africa"), ("Seoul", "South Korea"),
    ("Juba", "South Sudan"), ("Madrid", "Spain"), ("Sri Jayawardenepura Kotte", "Sri Lanka"),
    ("Khartoum", "Sudan"), ("Paramaribo", "Suriname"), ("Stockholm", "Sweden"), ("Bern", "Switzerland"),
    ("Damascus", "Syria"), ("Taipei", "Taiwan"), ("Dushanbe", "Tajikistan"), ("Dodoma", "Tanzania"),
    ("Bangkok", "Thailand"), ("Dili", "East Timor"), ("Lome", "Togo"), ("Nuku'alofa", "Tonga"),
    ("Port of Spain", "Trinidad and Tobago"), ("Tunis", "Tunisia"), ("Ankara", "Turkey"),
    ("Ashgabat", "Turkmenistan"), ("Funafuti", "Tuvalu"), ("Kampala", "Uganda"), ("Kyiv", "Kyiv"),
    ("Abu Dhabi", "United Arab Emirates"), ("London", "United Kingdom"), ("Washington, D.C.", "Washington, D.C."),
    ("Montevideo", "Uruguay"), ("Tashkent", "Uzbekistan"), ("Port Vila", "Vanuatu"),
    ("Vatican City", "Vatican City"), ("Caracas", "Venezuela"), ("Hanoi", "Vietnam"), ("Sanaa", "Yemen"),
    ("Lusaka", "Zambia"), ("Harare", "Zimbabwe"),
    ("Cape Town", "Cape Town"), ("Bloemfontein", "Bloemfontein"), ("La Paz", "La Paz"),
    ("Colombo", "Colombo"), ("The Hague", "The Hague"), ("Putrajaya", "Putrajaya"),
    ("Cotonou", "Cotonou"), ("Lobamba", "Lobamba"), ("Dar es Salaam", "Dar es Salaam"),
    ("Abidjan", "Abidjan"),
]

HP_BOOKS = [
    ("Philosopher's Stone", ["Sorcerer's Stone", "Harry Potter and the Philosopher's Stone", "Harry Potter and the Sorcerer's Stone"], "Harry Potter and the Philosopher's Stone"),
    ("Chamber of Secrets", ["Harry Potter and the Chamber of Secrets"], "Harry Potter and the Chamber of Secrets"),
    ("Prisoner of Azkaban", ["Harry Potter and the Prisoner of Azkaban"], "Harry Potter and the Prisoner of Azkaban"),
    ("Goblet of Fire", ["Harry Potter and the Goblet of Fire"], "Harry Potter and the Goblet of Fire"),
    ("Order of the Phoenix", ["Harry Potter and the Order of the Phoenix"], "Harry Potter and the Order of the Phoenix"),
    ("Half-Blood Prince", ["Harry Potter and the Half-Blood Prince"], "Harry Potter and the Half-Blood Prince"),
    ("Deathly Hallows", ["Harry Potter and the Deathly Hallows"], "Harry Potter and the Deathly Hallows"),
]

HP_CHARS = [
    ("Harry Potter", ["Harry"], "Harry Potter (character)"),
    ("Hermione Granger", ["Hermione"], "Hermione Granger"),
    ("Ron Weasley", ["Ron"], "Ron Weasley"),
    ("Albus Dumbledore", ["Dumbledore"], "Albus Dumbledore"),
    ("Lord Voldemort", ["Voldemort", "Tom Riddle", "You-Know-Who"], "Lord Voldemort"),
    ("Severus Snape", ["Snape"], "Severus Snape"),
    ("Rubeus Hagrid", ["Hagrid"], "Rubeus Hagrid"),
    ("Draco Malfoy", ["Draco", "Malfoy"], "Draco Malfoy"),
    ("Minerva McGonagall", ["McGonagall"], "Minerva McGonagall"),
    ("Sirius Black", ["Sirius"], "Sirius Black"),
    ("Remus Lupin", ["Lupin"], "Remus Lupin"),
    ("Neville Longbottom", ["Neville"], "Neville Longbottom"),
    ("Luna Lovegood", ["Luna"], "Luna Lovegood"),
    ("Ginny Weasley", ["Ginny"], "Ginny Weasley"),
    ("Fred Weasley", ["Fred"], "Fred and George Weasley"),
    ("George Weasley", ["George"], "Fred and George Weasley"),
    ("Bellatrix Lestrange", ["Bellatrix"], "Bellatrix Lestrange"),
    ("Dobby", ["Dobby"], "Dobby (Harry Potter)"),
    ("Hedwig", ["Hedwig"], "Hedwig (Harry Potter)"),
    ("Dolores Umbridge", ["Umbridge"], "Dolores Umbridge"),
    ("Cedric Diggory", ["Cedric"], "Cedric Diggory"),
    ("Cho Chang", ["Cho"], "Cho Chang"),
    ("Molly Weasley", ["Molly"], "Molly Weasley"),
    ("Arthur Weasley", ["Arthur"], "Arthur Weasley"),
    ("Lucius Malfoy", ["Lucius"], "Lucius Malfoy"),
    ("Peter Pettigrew", ["Wormtail", "Pettigrew"], "Peter Pettigrew"),
    ("Alastor Moody", ["Mad-Eye Moody", "Moody"], "Alastor Moody"),
    ("Nymphadora Tonks", ["Tonks"], "Nymphadora Tonks"),
    ("Fleur Delacour", ["Fleur"], "Fleur Delacour"),
    ("Viktor Krum", ["Krum"], "Viktor Krum"),
    ("Horace Slughorn", ["Slughorn"], "Horace Slughorn"),
    ("Sybill Trelawney", ["Trelawney"], "Sybill Trelawney"),
    ("Argus Filch", ["Filch"], "Argus Filch"),
    ("Nearly Headless Nick", ["Nick"], "Nearly Headless Nick"),
]

OLYMPIC = [
    ("Athens", "Athens"), ("Paris", "Paris"), ("St. Louis", "St. Louis"), ("London", "London"),
    ("Stockholm", "Stockholm"), ("Antwerp", "Antwerp"), ("Amsterdam", "Amsterdam"),
    ("Los Angeles", "Los Angeles"), ("Berlin", "Berlin"), ("Helsinki", "Helsinki"),
    ("Melbourne", "Melbourne"), ("Rome", "Rome"), ("Tokyo", "Tokyo"), ("Mexico City", "Mexico City"),
    ("Munich", "Munich"), ("Montreal", "Montreal"), ("Moscow", "Moscow"), ("Seoul", "Seoul"),
    ("Barcelona", "Barcelona"), ("Atlanta", "Atlanta"), ("Sydney", "Sydney"), ("Beijing", "Beijing"),
    ("Rio de Janeiro", "Rio de Janeiro"), ("Chamonix", "Chamonix"), ("St. Moritz", "St. Moritz"),
    ("Lake Placid", "Lake Placid, New York"), ("Garmisch-Partenkirchen", "Garmisch-Partenkirchen"),
    ("Oslo", "Oslo"), ("Cortina d'Ampezzo", "Cortina d'Ampezzo"), ("Squaw Valley", "Olympic Valley, California"),
    ("Innsbruck", "Innsbruck"), ("Grenoble", "Grenoble"), ("Sapporo", "Sapporo"),
    ("Sarajevo", "Sarajevo"), ("Calgary", "Calgary"), ("Albertville", "Albertville"),
    ("Lillehammer", "Lillehammer"), ("Nagano", "Nagano (city)"), ("Salt Lake City", "Salt Lake City"),
    ("Turin", "Turin"), ("Vancouver", "Vancouver"), ("Sochi", "Sochi"), ("Pyeongchang", "Pyeongchang County"),
    ("Milan", "Milan"),
]

SHAKESPEARE = [
    "The Tempest", "The Two Gentlemen of Verona", "The Merry Wives of Windsor", "Measure for Measure",
    "The Comedy of Errors", "Much Ado About Nothing", "Love's Labour's Lost", "A Midsummer Night's Dream",
    "The Merchant of Venice", "As You Like It", "The Taming of the Shrew", "All's Well That Ends Well",
    "Twelfth Night", "The Winter's Tale", "Pericles, Prince of Tyre", "The Two Noble Kinsmen",
    "King John", "Richard II", "Henry IV, Part 1", "Henry IV, Part 2", "Henry V", "Henry VI, Part 1",
    "Henry VI, Part 2", "Henry VI, Part 3", "Richard III", "Henry VIII", "Troilus and Cressida",
    "Coriolanus", "Titus Andronicus", "Romeo and Juliet", "Timon of Athens", "Julius Caesar",
    "Macbeth", "Hamlet", "King Lear", "Othello", "Antony and Cleopatra", "Cymbeline",
]

INSTRUMENTS = [
    "Piano", "Guitar", "Violin", "Viola", "Cello", "Double bass", "Flute", "Clarinet", "Oboe",
    "Bassoon", "Saxophone", "Trumpet", "Trombone", "French horn", "Tuba", "Harp", "Drums",
    "Xylophone", "Marimba", "Accordion", "Harmonica", "Banjo", "Mandolin", "Ukulele", "Bagpipes",
    "Organ", "Harpsichord", "Recorder", "Piccolo", "Timpani", "Tambourine", "Triangle", "Cymbals",
    "Gong", "Sitar", "Tabla", "Didgeridoo", "Lute", "Lyre", "Bugle", "Cornet", "Euphonium",
    "Glockenspiel", "Vibraphone", "Castanets", "Bongo drums", "Conga", "Kazoo", "Melodica",
    "Ocarina", "Baglama", "Dulcimer", "Theremin", "Kalimba", "Hang", "Steelpan", "Bodhran",
]

OCEANS = [
    ("Pacific Ocean", ["Pacific"], "Pacific Ocean"),
    ("Atlantic Ocean", ["Atlantic"], "Atlantic Ocean"),
    ("Indian Ocean", ["Indian"], "Indian Ocean"),
    ("Southern Ocean", ["Antarctic Ocean"], "Southern Ocean"),
    ("Arctic Ocean", ["Arctic"], "Arctic Ocean"),
]

LAKES = [
    ("Lake Superior", ["Superior"], "Lake Superior"),
    ("Lake Michigan", ["Michigan"], "Lake Michigan"),
    ("Lake Huron", ["Huron"], "Lake Huron"),
    ("Lake Erie", ["Erie"], "Lake Erie"),
    ("Lake Ontario", ["Ontario"], "Lake Ontario"),
]

ORGANS = [
    "Heart", "Brain", "Liver", "Lung", "Kidney", "Stomach", "Spleen", "Pancreas",
    "Gallbladder", "Bladder", "Small intestine", "Large intestine", "Skin", "Thyroid",
    "Eye", "Tongue", "Esophagus", "Appendix", "Uterus", "Ovary", "Testicle", "Diaphragm",
]

CHESS = ["King", "Queen", "Rook", "Bishop", "Knight", "Pawn"]

UN_LANGS = [
    ("Arabic", "Arabic"), ("Chinese", "Chinese language"), ("English", "English language"),
    ("French", "French language"), ("Russian", "Russian language"), ("Spanish", "Spanish language"),
]

EIGHT_K = [
    ("Everest", ["Mount Everest", "Sagarmatha", "Chomolungma"], "Mount Everest"),
    ("K2", ["Mount K2"], "K2"),
    ("Kangchenjunga", ["Kanchenjunga"], "Kangchenjunga"),
    ("Lhotse", ["Lhotse"], "Lhotse"),
    ("Makalu", ["Makalu"], "Makalu"),
    ("Cho Oyu", ["Cho Oyu"], "Cho Oyu"),
    ("Dhaulagiri", ["Dhaulagiri"], "Dhaulagiri"),
    ("Manaslu", ["Manaslu"], "Manaslu"),
    ("Nanga Parbat", ["Nanga Parbat"], "Nanga Parbat"),
    ("Annapurna", ["Annapurna"], "Annapurna"),
    ("Gasherbrum I", ["Hidden Peak"], "Gasherbrum I"),
    ("Broad Peak", ["Broad Peak"], "Broad Peak"),
    ("Gasherbrum II", ["Gasherbrum II"], "Gasherbrum II"),
    ("Shishapangma", ["Shishapangma"], "Shishapangma"),
]

BEATLES = [
    ("John Lennon", ["Lennon", "John"], "John Lennon"),
    ("Paul McCartney", ["McCartney", "Paul"], "Paul McCartney"),
    ("George Harrison", ["Harrison", "George"], "George Harrison"),
    ("Ringo Starr", ["Ringo", "Starr"], "Ringo Starr"),
]

ZODIAC = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

CONTINENTS = ["Africa", "Antarctica", "Asia", "Australia", "Europe", "North America", "South America"]

CAPITAL_WIKI = {
    "Brasilia": "Brasília",
    "Washington, D.C.": "Washington, D.C.",
    "Mexico City": "Mexico City",
    "Sao Tome": "São Tomé",
    "St George's": "St. George's, Grenada",
    "Male": "Malé",
    "San Jose": "San José, Costa Rica",
    "Djibouti": "Djibouti (city)",
    "Luxembourg": "Luxembourg City",
    "Guatemala City": "Guatemala City",
    "Panama City": "Panama City",
    "Kuwait City": "Kuwait City",
    "Andorra la Vella": "Andorra la Vella",
    "N'Djamena": "N'Djamena",
    "Kyiv": "Kyiv",
    "Vatican City": "Vatican City",
}

CHESS_WIKI = {
    "King": "King (chess)",
    "Queen": "Queen (chess)",
    "Rook": "Rook (chess)",
    "Bishop": "Bishop (chess)",
    "Knight": "Knight (chess)",
    "Pawn": "Pawn (chess)",
}

ZODIAC_WIKI = {sign: f"{sign} (astrology)" for sign in [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]}

PLAY_WIKI = {
    "Henry VIII": "Henry VIII (play)",
    "King John": "King John (play)",
    "Richard II": "Richard II (play)",
    "Henry V": "Henry V (play)",
    "Richard III": "Richard III (play)",
    "Julius Caesar": "Julius Caesar (play)",
    "Hamlet": "Hamlet",
    "Macbeth": "Macbeth",
    "Othello": "Othello",
    "Coriolanus": "Coriolanus",
    "Cymbeline": "Cymbeline",
    "Pericles, Prince of Tyre": "Pericles, Prince of Tyre",
}

DISNEY = [
    ("Snow White", ["Snow White"], "Snow White (Disney character)"),
    ("Cinderella", ["Cinderella"], "Cinderella (Disney character)"),
    ("Aurora", ["Sleeping Beauty"], "Aurora (Disney)"),
    ("Ariel", ["Ariel"], "Ariel (Disney)"),
    ("Belle", ["Belle"], "Belle (Disney)"),
    ("Jasmine", ["Jasmine"], "Jasmine (Disney)"),
    ("Pocahontas", ["Pocahontas"], "Pocahontas (character)"),
    ("Mulan", ["Mulan"], "Mulan (Disney character)"),
    ("Tiana", ["Tiana"], "Tiana (Disney)"),
    ("Rapunzel", ["Rapunzel"], "Rapunzel (Disney)"),
    ("Merida", ["Merida"], "Merida (Disney)"),
    ("Moana", ["Moana"], "Moana (character)"),
    ("Raya", ["Raya"], "Raya and the Last Dragon"),
]

FRANCE_BORDERS = [
    ("Andorra", ["Andorra"], "Andorra"),
    ("Belgium", ["Belgium"], "Belgium"),
    ("Germany", ["Germany"], "Germany"),
    ("Italy", ["Italy"], "Italy"),
    ("Luxembourg", ["Luxembourg"], "Luxembourg"),
    ("Monaco", ["Monaco"], "Monaco"),
    ("Spain", ["Spain"], "Spain"),
    ("Switzerland", ["Switzerland"], "Switzerland"),
]


def ans(canonical, wiki, aliases=None):
    extra = list(aliases or [])
    extra.extend(WORLD_COUNTRY_ALIASES.get(canonical, []))
    extra.extend(ELEMENT_ALIASES.get(canonical, []))
    # unique, keep canonical out of aliases
    seen = {canonical.lower()}
    clean = []
    for alias in extra:
        key = alias.lower()
        if key not in seen:
            seen.add(key)
            clean.append(alias)
    return {"canonical": canonical, "wiki": wiki, "aliases": clean}


def names(items):
    out = []
    for item in items:
        if isinstance(item, tuple):
            out.append(ans(item[0], item[-1], item[1] if len(item) == 3 else None))
        else:
            wiki = item
            if item == "Georgia":
                wiki = "Georgia (U.S. state)"
            elif item == "New York":
                wiki = "New York (state)"
            elif item == "Washington":
                wiki = "Washington (state)"
            out.append(ans(item, wiki))
    return out


def country_answers(rows):
    result = []
    for row in rows:
        if len(row) == 3:
            result.append(ans(row[0], row[2], row[1]))
        else:
            result.append(ans(row[0], row[1], WORLD_COUNTRY_ALIASES.get(row[0])))
    return result


ALL_COUNTRIES = []
for group in (EUROPE, AFRICA, SOUTH_AMERICA, ASIA, NORTH_AMERICA):
    for row in group:
        ALL_COUNTRIES.append(row[0] if not isinstance(row, str) else row)
ALL_COUNTRIES.extend(["Australia", "New Zealand", "Fiji", "Papua New Guinea", "Samoa"])
ALL_COUNTRIES = sorted(set(ALL_COUNTRIES))

TUBE_DECOYS = [
    "Baker Street", "Paddington", "Waterloo", "Westminster", "Camden Town", "Canary Wharf",
    "Wembley Park", "Richmond", "Wimbledon", "Heathrow Terminal 5", "Morden", "Edgware",
]


def category(cid, prompt, answers, domain):
    return {"id": cid, "prompt": prompt, "answers": answers, "domain": sorted(set(domain))}


def main():
    oscars = json.loads((ROOT / "pointless-oscars.json").read_text())
    pms = json.loads((ROOT / "pointless-pms.json").read_text())
    pms = [name for name in pms if name != "John Russell, 1st Earl Russell"]
    pm_answers = []
    for name in pms:
        aliases = []
        if name == "Winston Churchill":
            aliases = ["Churchill"]
        elif name == "Margaret Thatcher":
            aliases = ["Thatcher", "Mrs Thatcher"]
        elif name == "Tony Blair":
            aliases = ["Blair"]
        elif name == "Boris Johnson":
            aliases = ["Boris", "Johnson"]
        elif name == "William Pitt the Younger":
            aliases = ["Pitt the Younger", "William Pitt"]
        elif name == "William Pitt the Elder":
            aliases = ["Pitt the Elder"]
        elif name == "Robert Walpole":
            aliases = ["Walpole"]
        elif name == "H. H. Asquith":
            aliases = ["Asquith", "HH Asquith"]
        elif name == "David Lloyd George":
            aliases = ["Lloyd George"]
        elif name == "Alec Douglas-Home":
            aliases = ["Alec Douglas Home", "Douglas-Home"]
        wiki = "John Russell, 1st Earl Russell" if name == "Lord John Russell" else name
        if name == "Lord John Russell":
            aliases = ["John Russell", "Earl Russell", "John Russell, 1st Earl Russell"]
        pm_answers.append(ans(name, wiki, aliases))

    oscar_answers = []
    for film in oscars:
        aliases = []
        if film["answer"] == "The Lord of the Rings: The Return of the King":
            aliases = ["Return of the King", "Lord of the Rings"]
        oscar_answers.append(ans(film["answer"], film["wiki"], aliases))

    cats = [
        category("europe-countries", "Name a country in Europe — lowest score wins!", country_answers(EUROPE), ALL_COUNTRIES),
        category("africa-countries", "Name a country in Africa — lowest score wins!", country_answers(AFRICA), ALL_COUNTRIES),
        category("south-america-countries", "Name a country in South America — lowest score wins!", country_answers(SOUTH_AMERICA), ALL_COUNTRIES),
        category("asia-countries", "Name a country in Asia — lowest score wins!", country_answers(ASIA), ALL_COUNTRIES),
        category("north-america-countries", "Name a country in North America — lowest score wins!", country_answers(NORTH_AMERICA), ALL_COUNTRIES),
        category("france-borders", "Name a country that shares a land border with metropolitan France — lowest score wins!", names(FRANCE_BORDERS), ALL_COUNTRIES),
        category("us-states", "Name a US state — lowest score wins!", names(US_STATES), US_STATES + ["Washington DC", "Puerto Rico", "Guam"]),
        category("us-states-m", "Name a US state starting with M — lowest score wins!", names([s for s in US_STATES if s.startswith("M")]), US_STATES),
        category("chemical-elements", "Name a chemical element on the periodic table — lowest score wins!", [ans(element, "Mercury (element)" if element == "Mercury" else element, ELEMENT_ALIASES.get(element)) for element in ELEMENTS], ELEMENTS),
        category("noble-gases", "Name a noble gas — lowest score wins!", names(NOBLE), ELEMENTS),
        category("alkali-metals", "Name an alkali metal — lowest score wins!", names(ALKALI), ELEMENTS),
        category("planets", "Name a planet in the Solar System — lowest score wins!", [ans(planet, "Mercury (planet)" if planet == "Mercury" else planet) for planet in PLANETS], PLANETS + ["Pluto", "Ceres", "Eris", "Haumea", "Makemake", "Sun"]),
        category("major-moons", "Name a major moon in the Solar System — lowest score wins!", names(MOONS), [m[0] for m in MOONS] + PLANETS + ["Pluto", "Titan"]),
        category("central-line", "Name a London Underground station on the Central line — lowest score wins!", names(CENTRAL), [s[0] for s in CENTRAL + PICCADILLY + VICTORIA] + TUBE_DECOYS),
        category("piccadilly-line", "Name a London Underground station on the Piccadilly line — lowest score wins!", names(PICCADILLY), [s[0] for s in CENTRAL + PICCADILLY + VICTORIA] + TUBE_DECOYS),
        category("victoria-line", "Name a London Underground station on the Victoria line — lowest score wins!", names(VICTORIA), [s[0] for s in CENTRAL + PICCADILLY + VICTORIA] + TUBE_DECOYS),
        category("premier-league", "Name a club in the 2026–27 Premier League — lowest score wins!", names(PREMIER), [p[0] for p in PREMIER] + PREMIER_DECOYS),
        category("world-capitals", "Name a world capital city — lowest score wins!", [ans(c[0], CAPITAL_WIKI.get(c[0], c[0]), ["Brasilia"] if c[0] == "Brasilia" else ["Kiev"] if c[0] == "Kyiv" else ["Washington", "Washington DC"] if c[0] == "Washington, D.C." else None) for c in CAPITALS], [c[0] for c in CAPITALS] + ["New York", "Sydney", "Istanbul", "Mumbai", "Los Angeles", "Rio de Janeiro", "Lagos"]),
        category("oscar-best-picture", "Name an Oscar Best Picture winner — lowest score wins!", oscar_answers, [f["answer"] for f in oscars] + ["La La Land", "Saving Private Ryan", "Brokeback Mountain", "Pulp Fiction", "The Shawshank Redemption", "Goodfellas", "Avatar", "Barbie", "Wicked"]),
        category("harry-potter-books", "Name a Harry Potter book — lowest score wins!", names(HP_BOOKS), [b[0] for b in HP_BOOKS] + ["Fantastic Beasts", "The Cursed Child", "Quidditch Through the Ages", "The Hobbit"]),
        category("harry-potter-characters", "Name a Harry Potter character — lowest score wins!", names(HP_CHARS), [c[0] for c in HP_CHARS] + ["Gandalf", "Katniss", "Percy Jackson", "Sherlock Holmes"]),
        category("olympic-hosts", "Name an Olympic host city — lowest score wins!", names(OLYMPIC), [c[0] for c in OLYMPIC] + ["Denver", "Manchester", "Birmingham", "Cape Town", "Istanbul", "Madrid", "Chicago", "Doha"]),
        category("uk-prime-ministers", "Name a Prime Minister of the United Kingdom — lowest score wins!", pm_answers, [answer["canonical"] for answer in pm_answers] + ["John Russell", "Earl Russell", "Nicola Sturgeon", "Sadiq Khan", "Joe Biden", "Emmanuel Macron"]),
        category("shakespeare-plays", "Name a Shakespeare play — lowest score wins!", [ans(play, PLAY_WIKI.get(play, play)) for play in SHAKESPEARE], SHAKESPEARE + ["Waiting for Godot", "Death of a Salesman", "The Crucible", "Les Miserables"]),
        category("musical-instruments", "Name a musical instrument — lowest score wins!", names(INSTRUMENTS), INSTRUMENTS + ["Microphone", "Speaker", "Amp", "Laptop"]),
        category("oceans", "Name an ocean — lowest score wins!", names(OCEANS), [o[0] for o in OCEANS] + ["Mediterranean Sea", "Caribbean Sea", "Red Sea", "Black Sea", "North Sea"]),
        category("great-lakes", "Name one of the Great Lakes — lowest score wins!", names(LAKES), [l[0] for l in LAKES] + ["Lake Baikal", "Lake Victoria", "Loch Ness", "Caspian Sea"]),
        category("human-organs", "Name a human organ — lowest score wins!", [ans("Lungs" if organ == "Lung" else organ, "Lung" if organ == "Lung" else ("Esophagus" if organ == "Esophagus" else organ), ["Lung"] if organ == "Lung" else (["Oesophagus"] if organ == "Esophagus" else None)) for organ in ORGANS], ["Heart", "Brain", "Liver", "Lungs", "Kidney", "Stomach", "Spleen", "Pancreas", "Gallbladder", "Bladder", "Small intestine", "Large intestine", "Skin", "Thyroid", "Eye", "Tongue", "Esophagus", "Appendix", "Uterus", "Ovary", "Testicle", "Diaphragm", "Femur", "Skull", "Muscle", "Hair"]),
        category("chess-pieces", "Name a chess piece — lowest score wins!", [ans(piece, CHESS_WIKI[piece]) for piece in CHESS], CHESS + ["Joker", "Checker", "Dice"]),
        category("un-languages", "Name an official language of the United Nations — lowest score wins!", names(UN_LANGS), [l[0] for l in UN_LANGS] + ["German", "Japanese", "Hindi", "Portuguese", "Italian"]),
        category("eight-thousanders", "Name a mountain over 8,000 metres — lowest score wins!", names(EIGHT_K), [m[0] for m in EIGHT_K] + ["Mont Blanc", "Kilimanjaro", "Denali", "Fuji", "Matterhorn"]),
        category("beatles", "Name a member of the Beatles — lowest score wins!", names(BEATLES), [b[0] for b in BEATLES] + ["Mick Jagger", "Elvis Presley", "Freddie Mercury", "David Bowie"]),
        category("zodiac", "Name a star sign of the zodiac — lowest score wins!", [ans(sign, ZODIAC_WIKI[sign]) for sign in ZODIAC], ZODIAC + ["Ophiuchus"]),
        category("months", "Name a month of the year — lowest score wins!", names(MONTHS), MONTHS + ["Monday", "Sunday"]),
        category("continents", "Name a continent — lowest score wins!", names(CONTINENTS), CONTINENTS + ["America", "Eurasia", "Oceania"]),
        category("disney-princesses", "Name a Disney Princess — lowest score wins!", names(DISNEY), [d[0] for d in DISNEY] + ["Elsa", "Anna", "Mirabel", "Vanellope"]),
        category("uk-nations", "Name a country of the United Kingdom — lowest score wins!", names([
            ("England", ["England"], "England"),
            ("Scotland", ["Scotland"], "Scotland"),
            ("Wales", ["Wales"], "Wales"),
            ("Northern Ireland", ["Northern Ireland", "Ulster"], "Northern Ireland"),
        ]), ["England", "Scotland", "Wales", "Northern Ireland", "Ireland", "Cornwall", "Isle of Man", "Jersey"]),
        category("solar-system-bodies", "Name a planet or the Sun or the Moon — lowest score wins!", [ans(planet, "Mercury (planet)" if planet == "Mercury" else planet) for planet in PLANETS] + names([("Sun", ["The Sun"], "Sun"), ("Moon", ["The Moon", "Luna"], "Moon")]), PLANETS + ["Sun", "Moon", "Pluto"]),
    ]
    # Fix Brasilia wiki title
    for cat in cats:
        if cat["id"] == "world-capitals":
            for answer in cat["answers"]:
                if answer["canonical"] == "Brasilia":
                    answer["wiki"] = "Brasília"
                    answer["aliases"] = ["Brasilia"]
                if answer["canonical"] == "Kyiv":
                    answer["aliases"] = ["Kiev"]
                if answer["canonical"] == "Washington, D.C.":
                    answer["aliases"] = ["Washington", "Washington DC", "Washington D.C."]
                if answer["canonical"] == "Mexico City":
                    answer["wiki"] = "Mexico City"
    out = ROOT / "pointless-source.json"
    out.write_text(json.dumps({"categories": cats}, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {out} with {len(cats)} categories")


if __name__ == "__main__":
    main()
