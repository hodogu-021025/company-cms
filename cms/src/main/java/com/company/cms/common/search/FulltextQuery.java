package com.company.cms.common.search;

// MySQL 전문 인덱스(ngram, 2글자 단위) BOOLEAN MODE 검색식. 채팅 방 안 검색과 게시판 검색이 함께 쓴다.
// 공백으로 나눈 단어마다 +"단어" (모두 들어 있어야 하고, 단어 안의 글자는 붙어 있어야 한다).
// 한글·숫자로만 된 두 글자 이상 단어일 때만 전문 인덱스를 쓴다. 그 밖(한 글자, 영문 등)은 null → 호출 쪽이 LIKE 로 찾는다.
//  - 한 글자는 ngram 최소 길이(2) 미만이라 인덱스에 없다.
//  - 영문은 InnoDB 기본 불용어(a, i, in, on …)를 "포함하는" 2글자 조각을 ngram 파서가 색인에서 빼 버려
//    (main → "ai" 가 a 를 포함) 구절 검색이 자주 빗나간다
public final class FulltextQuery {

    private FulltextQuery() {
    }

    public static String booleanPhrases(String query) {
        StringBuilder sb = new StringBuilder();
        for (String word : query.split("\\s+")) {
            if (word.isEmpty()) continue;
            if (!word.matches("[\\p{IsHangul}0-9]{2,}")) return null;
            if (sb.length() > 0) sb.append(' ');
            sb.append('+').append('"').append(word).append('"');
        }
        return sb.length() == 0 ? null : sb.toString();
    }

    // LIKE 패턴의 특수문자(%, _, !)를 ! 로 이스케이프한다 (쿼리는 ESCAPE '!')
    public static String escapeLike(String query) {
        return query.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
