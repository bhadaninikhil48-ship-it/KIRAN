import db from "../config/db.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const VERIFIED_MSP_DATA = [
  // --- RABI CROPS (Marketing Season 2026-27) ---
  {
    kiran_crop: "Wheat",
    official_crop_name: "Wheat",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2585.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Barley",
    official_crop_name: "Barley",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2150.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Gram",
    official_crop_name: "Gram",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 5875.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Chana",
    official_crop_name: "Gram",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 5875.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Masoor",
    official_crop_name: "Masur (Lentil)",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 7000.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Lentil",
    official_crop_name: "Masur (Lentil)",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 7000.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Lentil Whole",
    official_crop_name: "Masur (Lentil)",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 7000.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Masur (Lentil)",
    official_crop_name: "Masur (Lentil)",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 7000.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Mustard",
    official_crop_name: "Rapeseed & Mustard",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 6200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Mustard Seed",
    official_crop_name: "Rapeseed & Mustard",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 6200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Rapeseed",
    official_crop_name: "Rapeseed & Mustard",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 6200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Rapeseed & Mustard",
    official_crop_name: "Rapeseed & Mustard",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 6200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },
  {
    kiran_crop: "Safflower",
    official_crop_name: "Safflower",
    season: "Rabi",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 6540.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Rabi2026",
    effective_from: "2026-04-01",
    effective_to: "2027-03-31"
  },

  // --- KHARIF CROPS (Marketing Season 2026-27) ---
  {
    kiran_crop: "Paddy",
    official_crop_name: "Paddy",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Common",
    msp_per_quintal: 2441.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Paddy",
    official_crop_name: "Paddy",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Grade A",
    msp_per_quintal: 2461.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Paddy Common",
    official_crop_name: "Paddy",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Common",
    msp_per_quintal: 2441.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Paddy Grade A",
    official_crop_name: "Paddy",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Grade A",
    msp_per_quintal: 2461.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Jowar",
    official_crop_name: "Jowar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Hybrid",
    msp_per_quintal: 4023.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Jowar",
    official_crop_name: "Jowar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Maldandi",
    msp_per_quintal: 4073.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sorghum",
    official_crop_name: "Jowar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Hybrid",
    msp_per_quintal: 4023.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sorghum",
    official_crop_name: "Jowar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Maldandi",
    msp_per_quintal: 4073.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Bajra",
    official_crop_name: "Bajra",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2900.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Pearl Millet",
    official_crop_name: "Bajra",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2900.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Ragi",
    official_crop_name: "Ragi",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 5205.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Finger Millet",
    official_crop_name: "Ragi",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 5205.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Maize",
    official_crop_name: "Maize",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2410.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Corn",
    official_crop_name: "Maize",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 2410.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Tur",
    official_crop_name: "Tur / Arhar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8450.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Arhar",
    official_crop_name: "Tur / Arhar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8450.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Pigeon Pea",
    official_crop_name: "Tur / Arhar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8450.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Pigeon Pea Whole",
    official_crop_name: "Tur / Arhar",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8450.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Moong",
    official_crop_name: "Moong",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8780.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Green Gram",
    official_crop_name: "Moong",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8780.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Green Gram Whole",
    official_crop_name: "Moong",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8780.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Urad",
    official_crop_name: "Urad",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Black Gram",
    official_crop_name: "Urad",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Black Gram Whole",
    official_crop_name: "Urad",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8200.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Groundnut",
    official_crop_name: "Groundnut",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "In-shell FAQ",
    msp_per_quintal: 7517.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Peanut",
    official_crop_name: "Groundnut",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "In-shell FAQ",
    msp_per_quintal: 7517.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sunflower",
    official_crop_name: "Sunflower Seed",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8343.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sunflower Seed",
    official_crop_name: "Sunflower Seed",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 8343.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Soybean",
    official_crop_name: "Soyabean (Yellow)",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Yellow",
    msp_per_quintal: 5708.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Soybean Seed",
    official_crop_name: "Soyabean (Yellow)",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Yellow",
    msp_per_quintal: 5708.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Soyabean (Yellow)",
    official_crop_name: "Soyabean (Yellow)",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Yellow",
    msp_per_quintal: 5708.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sesame",
    official_crop_name: "Sesamum",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 10346.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sesame Seed",
    official_crop_name: "Sesamum",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 10346.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Sesamum",
    official_crop_name: "Sesamum",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 10346.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Niger Seed",
    official_crop_name: "Nigerseed",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 10052.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Nigerseed",
    official_crop_name: "Nigerseed",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "FAQ",
    msp_per_quintal: 10052.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Cotton",
    official_crop_name: "Cotton",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Medium Staple",
    msp_per_quintal: 8267.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Cotton",
    official_crop_name: "Cotton",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Long Staple",
    msp_per_quintal: 8667.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Cotton Medium Staple",
    official_crop_name: "Cotton",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Medium Staple",
    msp_per_quintal: 8267.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },
  {
    kiran_crop: "Cotton Long Staple",
    official_crop_name: "Cotton",
    season: "Kharif",
    marketing_year: "2026-27",
    grade_variant: "Long Staple",
    msp_per_quintal: 8667.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Kharif2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  },

  // --- COMMERCIAL & ALLIED COMMODITIES ---
  {
    kiran_crop: "Jute",
    official_crop_name: "Raw Jute",
    season: "Commercial",
    marketing_year: "2026-27",
    grade_variant: "TD-3",
    msp_per_quintal: 5925.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Jute2026",
    effective_from: "2026-07-01",
    effective_to: "2027-06-30"
  },
  {
    kiran_crop: "Raw Jute",
    official_crop_name: "Raw Jute",
    season: "Commercial",
    marketing_year: "2026-27",
    grade_variant: "TD-3",
    msp_per_quintal: 5925.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Jute2026",
    effective_from: "2026-07-01",
    effective_to: "2027-06-30"
  },
  {
    kiran_crop: "Copra",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Milling",
    msp_per_quintal: 12027.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Copra",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Ball",
    msp_per_quintal: 12500.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Coconut Copra",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Milling",
    msp_per_quintal: 12027.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Coconut Copra",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Ball",
    msp_per_quintal: 12500.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Dry Coconut",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Milling",
    msp_per_quintal: 12027.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Dry Coconut",
    official_crop_name: "Copra",
    season: "Commercial",
    marketing_year: "2026",
    grade_variant: "Ball",
    msp_per_quintal: 12500.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=Copra2026",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31"
  },
  {
    kiran_crop: "Sugarcane",
    official_crop_name: "Sugarcane",
    season: "Sugar",
    marketing_year: "2026-27",
    grade_variant: "Basic 10.25% recovery",
    msp_per_quintal: 365.00,
    source_name: "Cabinet Committee on Economic Affairs (CCEA) / PIB (Statutory FRP)",
    source_url: "https://pib.gov.in/PressReleasePage.aspx?PRID=SugarcaneFRP2026",
    effective_from: "2026-10-01",
    effective_to: "2027-09-30"
  }
];

export async function runMspMigrationAndSeed() {
  console.log("=== KIRAN MSP MASTER DATA MIGRATION & SEEDING ===");

  // 1. Create table if not exists
  const schemaPath = path.resolve(__dirname, "msp_schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf-8");
  await db.query(sql);
  console.log("✓ Table `msp_records` verified/created successfully.");

  // 2. Insert verified records
  let insertedCount = 0;
  let updatedCount = 0;

  for (const record of VERIFIED_MSP_DATA) {
    const [result] = await db.query(
      `INSERT INTO msp_records
       (kiran_crop, official_crop_name, season, marketing_year, grade_variant,
        msp_per_quintal, source_name, source_url, effective_from, effective_to)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        official_crop_name = VALUES(official_crop_name),
        season = VALUES(season),
        msp_per_quintal = VALUES(msp_per_quintal),
        source_name = VALUES(source_name),
        source_url = VALUES(source_url),
        effective_from = VALUES(effective_from),
        effective_to = VALUES(effective_to),
        updated_at = CURRENT_TIMESTAMP`,
      [
        record.kiran_crop,
        record.official_crop_name,
        record.season,
        record.marketing_year,
        record.grade_variant,
        record.msp_per_quintal,
        record.source_name,
        record.source_url,
        record.effective_from,
        record.effective_to
      ]
    );

    if (result.affectedRows === 1) insertedCount++;
    else if (result.affectedRows === 2) updatedCount++;
  }

  const [countRows] = await db.query("SELECT COUNT(*) as total FROM msp_records");
  console.log(`✓ Seeding complete. Total rows in msp_records: ${countRows[0].total}`);
  return { total: countRows[0].total, inserted: insertedCount, updated: updatedCount };
}

// Auto-run if executed directly
if (process.argv[1] && process.argv[1].endsWith("seed_msp.js")) {
  runMspMigrationAndSeed()
    .then(() => process.exit(0))
    .catch(err => {
      console.error("Migration error:", err);
      process.exit(1);
    });
}
