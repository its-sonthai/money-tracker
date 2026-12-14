package com.moneytracker.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MoneyTrackerNotificationListenerTest {

    @Test
    public void blocksAccentedAndUnaccentedVietnameseOtpAndCredentials() {
        String[] sensitiveBodies = new String[] {
                "VCB: Mã xác thực của quý khách là 849201 cho giao dịch -5,000,000 VND. Không chia sẻ mã này.",
                "MB Bank: Mật khẩu đăng nhập tạm thời là 991122 (-100,000 VND).",
                "Techcombank: SmartOTP 441299 để xác nhận chuyển khoản -2,000,000 VND.",
                "BIDV: Mã PIN giao dịch của bạn là 1234. Do not share this code.",
                "ACB: Verification code 662211 for card CVV update."
        };

        for (String body : sensitiveBodies) {
            assertTrue("Expected sensitive detection for: " + body,
                    MoneyTrackerNotificationListener.isSensitiveText(body));
            assertNull("Expected OTP/credential notification to be dropped: " + body,
                    MoneyTrackerNotificationListener.parseTransactionCandidate("Bank Security", body));
        }
    }

    @Test
    public void ignoresPromotionalAndLoginAlerts() {
        assertNull(MoneyTrackerNotificationListener.parseTransactionCandidate(
                "MB Bank",
                "Ưu đãi flash sale mở thẻ tín dụng hoàn +500,000 VND ngay hôm nay!"
        ));
        assertNull(MoneyTrackerNotificationListener.parseTransactionCandidate(
                "VCB Digibank",
                "Đăng nhập thành công trên thiết bị mới lúc 14-12-2026."
        ));
    }

    @Test
    public void parsesMajorVietnameseBanksAndIgnoresHyphenatedDates() {
        // VCB signed outflow
        MoneyTrackerNotificationListener.ParsedNativeCandidate vcb =
                MoneyTrackerNotificationListener.parseTransactionCandidate(
                        "VCB Digibank",
                        "So du TK VCB xxxxx1234 -185,000 VND luc 08-12-2026 12:15:30. GRAB FOOD."
                );
        assertNotNull(vcb);
        assertEquals("-", vcb.sign);
        assertEquals(185000L, vcb.amount);

        // TPBank (-)_format
        MoneyTrackerNotificationListener.ParsedNativeCandidate tpb =
                MoneyTrackerNotificationListener.parseTransactionCandidate(
                        "TPBank Mobile",
                        "TPBank: TK 01234567801 (-)_92,000VND vao 08/12/2026 18:15. XANH SM."
                );
        assertNotNull(tpb);
        assertEquals("-", tpb.sign);
        assertEquals(92000L, tpb.amount);

        // VPBank verbal outflow preceded by hyphenated date (regression: must parse 215000, NOT 12!)
        MoneyTrackerNotificationListener.ParsedNativeCandidate vpb =
                MoneyTrackerNotificationListener.parseTransactionCandidate(
                        "VPBank NEO",
                        "VPBank: Ngay 14-12-2026 TK *9021 giam 215,000 VND. ND: PHARMACITY Q1."
                );
        assertNotNull(vpb);
        assertEquals("-", vpb.sign);
        assertEquals(215000L, vpb.amount);

        // ACB inflow
        MoneyTrackerNotificationListener.ParsedNativeCandidate acb =
                MoneyTrackerNotificationListener.parseTransactionCandidate(
                        "ACB ONE",
                        "ACB: TK 8832xxxx12 tang +4,500,000 VND luc 14-12-2026 15:40. FREELANCE."
                );
        assertNotNull(acb);
        assertEquals("+", acb.sign);
        assertEquals(4500000L, acb.amount);

        assertFalse(MoneyTrackerNotificationListener.isSensitiveText("POS HIGHLANDS COFFEE -65,000 VND"));
    }
}
