-- 결제 수단 (모의 결제). 카드는 카드사·끝 4자리를 함께 남기고, 간편결제(카카오페이·토스페이)는 수단만 남긴다.
-- 이전 결제는 모두 테스트 카드 결제였다
ALTER TABLE payments
    ADD COLUMN method VARCHAR(20) NOT NULL DEFAULT 'CARD' COMMENT 'CARD 카드 / KAKAOPAY 카카오페이 / TOSSPAY 토스페이' AFTER amount;
