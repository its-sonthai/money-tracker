import type { AllowedBankApp, VietnamBankCode } from '../types/index.ts';

export interface VietnamBankSpec {
  code: VietnamBankCode;
  name: string;
  shortName: string;
  appName: string;
  androidPackage: string;
  color: string;
  openBankingStatus: string;
  sampleNotificationTemplates: {
    label: string;
    title: string;
    body: string;
  }[];
}

export const VIETNAM_BANKS: VietnamBankSpec[] = [
  {
    code: 'VCB',
    name: 'Vietcombank',
    shortName: 'VCB',
    appName: 'VCB Digibank',
    androidPackage: 'com.VCB',
    color: '#006837',
    openBankingStatus: 'Circular 64 compliance roadmap (No public indie API; aggregator via SePay/Casso)',
    sampleNotificationTemplates: [
      {
        label: 'VCB — GrabFood Spend (185k)',
        title: 'VCB Digibank',
        body: 'So du TK VCB xxxxx1234 -185,000 VND luc 08-12-2026 12:15:30. Ref: MBVCB.892341. GRAB FOOD 08219234 HCM. So du: 24,315,000 VND.',
      },
      {
        label: 'VCB — Incoming Salary (28M)',
        title: 'VCB Digibank',
        body: 'So du TK VCB xxxxx1234 +28,000,000 VND luc 08-12-2026 09:05:11. Ref: 065896. CTY TNHH TECH VIET thanh toan luong T12. So du: 52,315,000 VND.',
      },
    ],
  },
  {
    code: 'MB',
    name: 'MB Bank',
    shortName: 'MB',
    appName: 'MB Bank',
    androidPackage: 'com.mbmobile',
    color: '#1D4ED8',
    openBankingStatus: 'BaaS partner program (No public indie API; aggregator via SePay/Casso)',
    sampleNotificationTemplates: [
      {
        label: 'MB — Transfer to Nguyen Van A (250k)',
        title: 'MB Bank',
        body: '[MBALERT] TK xxx8899 | GD: -250,000VND | 08/12/2026 13:42:10 | ND: MB BANK TRANSFER TO NGUYEN VAN A | So du: 11,750,000 VND',
      },
      {
        label: 'MB — Netflix Subscription (260k)',
        title: 'MB Bank',
        body: '[MBALERT] TK xxx8899 | GD: -260,000VND | 08/12/2026 08:00:02 | ND: THANH TOAN THE NETFLIX.COM SG | So du: 11,490,000 VND',
      },
      {
        label: 'MB — Large Shopping Spike (1.85M)',
        title: 'MB Bank',
        body: '[MBALERT] TK xxx8899 | GD: -1,850,000VND | 08/12/2026 16:20:44 | ND: UNIQLO VINCOM CENTER HCM | So du: 9,640,000 VND',
      },
    ],
  },
  {
    code: 'TCB',
    name: 'Techcombank',
    shortName: 'TCB',
    appName: 'Techcombank Mobile',
    androidPackage: 'vn.com.techcombank.mobile',
    color: '#DC2626',
    openBankingStatus: 'Enterprise Open API gateway (No public indie API)',
    sampleNotificationTemplates: [
      {
        label: 'TCB — Highlands Coffee (75k)',
        title: 'Techcombank Mobile',
        body: 'Techcombank: Tai khoan 1903xxxxxx010 phat sinh giao dich -75,000 VND luc 08/12/2026 08:45:15. Noi dung: POS HIGHLANDS COFFEE LE LOI. So du kha dung: 15,125,000 VND.',
      },
      {
        label: 'TCB — Refund from Shopee (420k)',
        title: 'Techcombank Mobile',
        body: 'Techcombank: Tai khoan 1903xxxxxx010 phat sinh giao dich +420,000 VND luc 08/12/2026 11:10:00. Noi dung: HOAN TIEN SHOPEE PAY REFUND 99281. So du kha dung: 15,545,000 VND.',
      },
    ],
  },
  {
    code: 'BIDV',
    name: 'BIDV',
    shortName: 'BIDV',
    appName: 'BIDV SmartBanking',
    androidPackage: 'com.vnpay.bidv',
    color: '#0369A1',
    openBankingStatus: 'Circular 64 roadmap; partner API only',
    sampleNotificationTemplates: [
      {
        label: 'BIDV — EVN Electricity Bill (1.12M)',
        title: 'BIDV SmartBanking',
        body: 'BIDV: Tai khoan *6888 giam -1,120,000 VND luc 08/12/2026 10:12. ND: Thanh toan tien dien EVN HCMC thang 11. So du TK: 18,880,000 VND.',
      },
    ],
  },
  {
    code: 'VTB',
    name: 'VietinBank',
    shortName: 'VTB',
    appName: 'VietinBank iPay',
    androidPackage: 'com.vietinbank.ipay',
    color: '#0284C7',
    openBankingStatus: 'Enterprise Open API; partner onboarding required',
    sampleNotificationTemplates: [
      {
        label: 'VietinBank — WinMart Groceries (340k)',
        title: 'VietinBank iPay',
        body: 'VietinBank: TK 108xxxx4421 GD -340,000 VND luc 08/12/2026 17:30. ND: QR PAY WINMART NGUYEN THI MINH KHAI. SD: 8,210,000 VND.',
      },
    ],
  },
  {
    code: 'TPB',
    name: 'TPBank',
    shortName: 'TPB',
    appName: 'TPBank Mobile',
    androidPackage: 'com.tpb.mb.gprsandroid',
    color: '#7C3AED',
    openBankingStatus: 'Partner API / SePay & Casso aggregator support',
    sampleNotificationTemplates: [
      {
        label: 'TPBank — Xanh SM Taxi (92k)',
        title: 'TPBank Mobile',
        body: 'TPBank: TK 01234567801 (-)_92,000VND vao 08/12/2026 18:15. ND: XANH SM TAXI RIDE 4481. So du: 3,058,000 VND.',
      },
    ],
  },
  {
    code: 'VPB',
    name: 'VPBank',
    shortName: 'VPB',
    appName: 'VPBank NEO',
    androidPackage: 'com.vnpay.vpbankonline',
    color: '#15803D',
    openBankingStatus: 'Partner API / aggregator support',
    sampleNotificationTemplates: [
      {
        label: 'VPBank — Pharmacity Healthcare (215k)',
        title: 'VPBank NEO',
        body: 'VPBank: TK *9021 giam 215,000 VND ngay 08/12/2026 19:05. ND: THANH TOAN PHARMACITY Q1. So du: 6,410,000 VND.',
      },
    ],
  },
  {
    code: 'ACB',
    name: 'ACB',
    shortName: 'ACB',
    appName: 'ACB ONE',
    androidPackage: 'com.acb.mobile',
    color: '#2563EB',
    openBankingStatus: 'Partner API / SePay & Casso aggregator support',
    sampleNotificationTemplates: [
      {
        label: 'ACB — Freelance Design Invoice (+4.5M)',
        title: 'ACB ONE',
        body: 'ACB: TK 8832xxxx12 tang +4,500,000 VND luc 08/12/2026 15:40. ND: THANH TOAN HOP DONG FREELANCE UI. So du: 14,900,000 VND.',
      },
    ],
  },
];

export const DEFAULT_ALLOWED_BANK_APPS: AllowedBankApp[] = VIETNAM_BANKS.map((b) => ({
  bankCode: b.code,
  bankName: b.name,
  appName: b.appName,
  androidPackage: b.androidPackage,
  enabled: b.code === 'VCB' || b.code === 'MB' || b.code === 'TCB',
}));

export function getBankByPackage(androidPackage: string): VietnamBankSpec | undefined {
  return VIETNAM_BANKS.find(
    (b) => b.androidPackage.toLowerCase() === androidPackage.trim().toLowerCase()
  );
}

export function getBankByCode(code?: VietnamBankCode): VietnamBankSpec | undefined {
  if (!code) return undefined;
  return VIETNAM_BANKS.find((b) => b.code === code);
}
