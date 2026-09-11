package com.company.cms;

import com.company.cms.common.util.PhoneNumberFormatter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PhoneNumberFormatterTest {

    @ParameterizedTest
    @CsvSource({
            "01012345678, 010-1234-5678",
            "010-1234-5678, 010-1234-5678",
            "010 1234 5678, 010-1234-5678",
            "(010) 1234.5678, 010-1234-5678",
            "0212345678, 02-1234-5678",
            "021234567, 02-123-4567",
            "0311234567, 031-123-4567",
            "0161234567, 016-123-4567",
            "15881234, 1588-1234",
    })
    void 어떤_식으로_입력해도_하이픈이_들어간_표준_형식이_된다(String raw, String expected) {
        assertEquals(expected, PhoneNumberFormatter.normalize(raw));
    }

    @Test
    void null_은_그대로_null_이다() {
        assertNull(PhoneNumberFormatter.normalize(null));
    }

    @ParameterizedTest
    @CsvSource({"''", "abc", "010-12", "0101234567890", "031123456"})
    void 자릿수가_맞지_않으면_거부한다(String raw) {
        assertThrows(IllegalArgumentException.class, () -> PhoneNumberFormatter.normalize(raw));
    }
}
