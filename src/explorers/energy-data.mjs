// Verified 30 Nov 2026 against Ofgem November 2026 Annex 9, sheet "1b Historical level tables".
// Direct Debit ("Other Payment Method"), GB arithmetic regional mean.
// Nil rows 13–27; typical-use rows 32–46; electricity AE/AF, gas CQ/CR.
// Original full precision retained; render to pounds only at the interface.
export const ENERGY_PRESETS = {
  "2026-q4": {
    "label": "Oct–Dec 2026",
    "status": "Published rates",
    "published": "2026-11-25",
    "electricity": {
      "typicalUse": 2500,
      "vat": 0,
      "nil": {
        "DF": 0,
        "CM": 0,
        "AA": 0,
        "PC": 3.4102172359204843,
        "NC": 123.62351857142858,
        "OC": 0,
        "SMNCC": -0.9912442509900002,
        "IC": 9.749696142916962,
        "PAAC": 0,
        "PAP": 0,
        "CO": 48.2079474701776,
        "DRC": 6.2678539860838,
        "EBIT": 5.340335966259166,
        "HAP": 1.0539295527039383,
        "Levelisation": 3.4819013671345993
      },
      "typical": {
        "DF": 340.73232626857873,
        "CM": 38.44239755385366,
        "AA": 0,
        "PC": 71.93532673183778,
        "NC": 228.59449608138593,
        "OC": 0,
        "SMNCC": -1.4365858709999997,
        "IC": 19.237465433564605,
        "PAAC": 0,
        "PAP": 0,
        "CO": 98.38395188940048,
        "DRC": 26.680973040751578,
        "EBIT": 23.11340129240047,
        "HAP": 9.034803802064967,
        "Levelisation": 3.4819013671345993
      }
    },
    "gas": {
      "typicalUse": 9500,
      "vat": 0.05,
      "nil": {
        "DF": 0,
        "CM": 0,
        "AA": 0,
        "PC": 7.228117235920483,
        "NC": 0,
        "OC": 0,
        "SMNCC": -3.78873766764,
        "IC": 11.687900549182075,
        "PAAC": 0,
        "PAP": 0,
        "CO": 76.15864018974517,
        "DRC": 3.1989107703003294,
        "EBIT": 2.71228346890674,
        "HAP": 1.4230629540740591,
        "Levelisation": 4.564813415715416
      },
      "typical": {
        "DF": 433.25146665290873,
        "CM": 0,
        "AA": 0,
        "PC": 24.456752198522473,
        "NC": 188.74077412897805,
        "OC": 0,
        "SMNCC": -5.490924156,
        "IC": 16.053480642366853,
        "PAAC": 0,
        "PAP": 0,
        "CO": 105.56104600698963,
        "DRC": 25.11270825768013,
        "EBIT": 22.609451897704464,
        "HAP": 9.10017184314402,
        "Levelisation": 4.564813415715416
      }
    },
    "publishedTotal": 1723.3581855223829
  },
  "2027-q1": {
    "label": "Jan–Mar 2027",
    "status": "Announced 25 Nov 2026",
    "published": "2026-11-25",
    "electricity": {
      "typicalUse": 2500,
      "vat": 0,
      "nil": {
        "DF": 0,
        "CM": 0,
        "AA": 0,
        "PC": 3.4102172359204843,
        "NC": 123.62351857142858,
        "OC": 0,
        "SMNCC": -0.9912442509900002,
        "IC": 9.749696142916962,
        "PAAC": 0,
        "PAP": 0,
        "CO": 48.2079474701776,
        "DRC": 6.2678539860838,
        "EBIT": 4.9315094210443045,
        "HAP": 1.0479439232554475,
        "Levelisation": 3.6523440851754203
      },
      "typical": {
        "DF": 490.0638759511118,
        "CM": 38.44239755385366,
        "AA": 0,
        "PC": 71.93532673183778,
        "NC": 228.59449608138593,
        "OC": 0,
        "SMNCC": -1.4365858709999997,
        "IC": 19.237465433564605,
        "PAAC": 0,
        "PAP": 0,
        "CO": 98.38395188940048,
        "DRC": 31.6193286700297,
        "EBIT": 25.3419843445349,
        "HAP": 11.3260981702015,
        "Levelisation": 3.6523440851754203
      }
    },
    "gas": {
      "typicalUse": 9500,
      "vat": 0.05,
      "nil": {
        "DF": 0,
        "CM": 0,
        "AA": 0,
        "PC": 7.228117235920483,
        "NC": 0,
        "OC": 0,
        "SMNCC": -3.78873766764,
        "IC": 11.687900549182075,
        "PAAC": 0,
        "PAP": 0,
        "CO": 76.15864018974517,
        "DRC": 3.1989107703003294,
        "EBIT": 2.3753312255776176,
        "HAP": 1.4181296362794775,
        "Levelisation": 4.781453235192273
      },
      "typical": {
        "DF": 687.5852415166702,
        "CM": 0,
        "AA": 0,
        "PC": 24.456752198522473,
        "NC": 188.74077412897805,
        "OC": 0,
        "SMNCC": -5.490924156,
        "IC": 16.053480642366853,
        "PAAC": 0,
        "PAP": 0,
        "CO": 105.56104600698963,
        "DRC": 33.3826597395031,
        "EBIT": 26.40302532849278,
        "HAP": 13.0004947091699,
        "Levelisation": 4.781453235192273
      }
    },
    "publishedTotal": 2166.3583865574756
  }
};

export const ENERGY_SOURCES = {
  model: 'https://www.ofgem.gov.uk/sites/default/files/2026-11/annex-9-levelisation-allowance-methodology-and-levelised-cap-levels.xlsx',
  summary: 'https://www.ofgem.gov.uk/sites/default/files/2026-11/summary-of-changes-to-energy-price-cap-1-January-to-31-March-2027.pdf',
  renewables: 'https://www.gov.uk/government/publications/domestic-energy-tariff-reductions-2026-guidance-for-energy-suppliers/ro-to-exchequer-and-eco-costs-schemes-guidance-for-suppliers-html'
};

// DESNZ guidance section 4.3: full RO cost = buyout price × obligation level / 1000 (£/kWh).
// The public share is 75% in both source periods. This transparent scenario uses the
// standard support formula, rather than rebuilding Ofgem's full policy allowance.
export const RO_COST_PER_KWH = 69.34 * 0.472 / 1000;
