UN_MEMBERS = {
    "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
    "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana",
    "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cape Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad",
    "Chile", "China", "Colombia", "Comoros", "Republic of the Congo", "Costa Rica", "Ivory Coast", "Croatia", "Cuba", "Cyprus", "Czechia",
    "North Korea", "DR Congo", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea",
    "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji", "Finland", "France", "Gabon", "The Gambia", "Georgia", "Germany", "Ghana", "Greece",
    "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq",
    "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Kuwait", "Kyrgyzstan", "Laos", "Latvia",
    "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali",
    "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique",
    "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman",
    "Pakistan", "Palau", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "South Korea", "Moldova",
    "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino",
    "São Tomé and Príncipe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia",
    "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
    "Tajikistan", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu", "Uganda",
    "Ukraine", "United Arab Emirates", "United Kingdom", "Tanzania", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Venezuela", "Vietnam",
    "Yemen", "Zambia", "Zimbabwe",
}
UN_OBSERVERS = {"Vatican City", "Palestine"}

TERRITORY_OF = {
    "American Samoa": "United States", "Guam": "United States", "Northern Mariana Islands": "United States", "Puerto Rico": "United States",
    "United States Virgin Islands": "United States", "Anguilla": "United Kingdom", "Ascension and Tristan da Cunha": "United Kingdom",
    "Saint Helena, Ascension and Tristan da Cunha": "United Kingdom", "Bermuda": "United Kingdom", "British Virgin Islands": "United Kingdom",
    "Cayman Islands": "United Kingdom", "Falkland Islands": "United Kingdom", "Gibraltar": "United Kingdom", "Guernsey": "United Kingdom",
    "Isle of Man": "United Kingdom", "Jersey": "United Kingdom", "Montserrat": "United Kingdom", "Pitcairn": "United Kingdom",
    "South Georgia and the South Sandwich Islands": "United Kingdom", "Turks and Caicos Islands": "United Kingdom",
    "British Indian Ocean Territory": "United Kingdom", "Aruba": "Netherlands", "Bonaire": "Netherlands", "Curaçao": "Netherlands",
    "Sint Eustatius and Saba": "Netherlands", "Sint Maarten": "Netherlands", "Faroe Islands": "Denmark", "Greenland": "Denmark",
    "French Guiana": "France", "French Polynesia": "France", "Guadeloupe": "France", "Martinique": "France", "Mayotte": "France",
    "New Caledonia": "France", "Réunion": "France", "Saint Barthélemy": "France", "Saint Martin": "France", "Saint Pierre and Miquelon": "France",
    "Wallis and Futuna": "France", "French Southern Territories": "France", "Cocos (Keeling) Islands": "Australia", "Christmas Island": "Australia",
    "Norfolk Island": "Australia", "Cook Islands": "New Zealand", "Niue": "New Zealand", "Tokelau": "New Zealand", "Macau": "China",
    "Hong Kong": "China", "Åland Islands": "Finland", "Svalbard and Jan Mayen": "Norway",
}

ALIASES = {
    "Brunei Darussalam": "Brunei", "Russian Federation": "Russia", "Sint Maarten (Dutch part)": "Sint Maarten", "Saint Martin (French part)": "Saint Martin",
    "Holy See (Vatican City State)": "Vatican City", "Macao": "Macau", "XK": "Kosovo", "Abkhazia": "Georgia", "Cabo Verde": "Cape Verde",
    "Côte d'Ivoire": "Ivory Coast", "Gambia": "The Gambia", "Congo": "Republic of the Congo", "Türkiye": "Turkey", "Viet Nam": "Vietnam",
    "Lao People's Democratic Republic": "Laos", "Syrian Arab Republic": "Syria", "Korea, Republic of": "South Korea", "Republic of Korea": "South Korea",
    "Korea, Democratic People's Republic of": "North Korea", "Iran, Islamic Republic of": "Iran", "Moldova, Republic of": "Moldova",
    "Tanzania, United Republic of": "Tanzania", "Bolivia, Plurinational State of": "Bolivia", "Venezuela, Bolivarian Republic of": "Venezuela",
    "Swaziland": "Eswatini", "Czech Republic": "Czechia", "East Timor": "Timor-Leste", "Burma": "Myanmar", "Virgin Islands, U.S.": "United States Virgin Islands",
    "Virgin Islands, British": "British Virgin Islands", "Falkland Islands (Malvinas)": "Falkland Islands",
    "Federated States of": "Micronesia", "State of": "Palestine", "The Democratic Republic of the": "DR Congo",
}
TAILS = [("Micronesia, Federated States of", "Micronesia"), ("Palestine, State of", "Palestine"),
         ("Congo, The Democratic Republic of the", "DR Congo"), ("Democratic Republic of the Congo", "DR Congo")]


def clean_area(area: str) -> str:
    for long, short in TAILS:
        if area.endswith(long):
            return area[: -len(long)] + short
    parts = [x.strip() for x in area.split(",")]
    if parts and parts[-1] in ALIASES:
        parts[-1] = ALIASES[parts[-1]]
    return ", ".join(p for p in parts if p)


def country_status(name: str) -> dict:
    if name in UN_MEMBERS:
        return {"status": "un"}
    if name in UN_OBSERVERS:
        return {"status": "observer"}
    return {"status": "territory", **({"of": TERRITORY_OF[name]} if name in TERRITORY_OF else {})}

LANDLOCKED = {
    "Afghanistan", "Andorra", "Armenia", "Austria", "Azerbaijan", "Belarus", "Bhutan", "Bolivia", "Botswana", "Burkina Faso", "Burundi",
    "Central African Republic", "Chad", "Czechia", "Eswatini", "Ethiopia", "Hungary", "Kazakhstan", "Kyrgyzstan", "Laos", "Lesotho",
    "Liechtenstein", "Luxembourg", "Malawi", "Mali", "Moldova", "Mongolia", "Nepal", "Niger", "North Macedonia", "Paraguay", "Rwanda",
    "San Marino", "Serbia", "Slovakia", "South Sudan", "Switzerland", "Tajikistan", "Turkmenistan", "Uganda", "Uzbekistan", "Vatican City",
    "Zambia", "Zimbabwe",
}


def without_beaches(names: set) -> list:
    return [{"name": n, "landlocked": n in LANDLOCKED, "observer": n in UN_OBSERVERS} for n in sorted((UN_MEMBERS | UN_OBSERVERS) - names)]
