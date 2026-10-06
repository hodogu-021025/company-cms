package com.company.cms.domain.billing;

import java.util.Map;

// 모의 결제가 받는 테스트 카드. 실제 카드 번호를 입력하지 않도록 이 번호들만 받고 나머지는 거절한다.
// 결제 화면(CheckoutPage)의 "테스트 카드" 안내와 같은 목록이다
public final class TestCards {

    // declineReason 이 있으면 카드사가 승인을 거절하는 카드
    public record Card(String brand, String declineReason) {
    }

    private static final Map<String, Card> CARDS = Map.of(
            "4242424242424242", new Card("VISA", null),
            "5555555555554444", new Card("MASTER", null),
            "4000000000000002", new Card("VISA", "카드사에서 승인을 거절했습니다. (한도 초과)"),
            "4000000000009995", new Card("VISA", "카드 잔액이 부족합니다."));

    private TestCards() {
    }

    // 숫자만 남긴 16자리 번호로 찾는다. 테스트 카드가 아니면 null
    public static Card find(String digits) {
        return CARDS.get(digits);
    }
}
