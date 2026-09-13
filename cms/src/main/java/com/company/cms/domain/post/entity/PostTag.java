package com.company.cms.domain.post.entity;

import java.util.List;

// 글의 세부 카테고리(말머리). 공지사항 글은 공지·중요·이벤트 중 하나, 게시판 글은 일반·익명 중 하나를 단다.
// 화면에서는 제목 앞에 "[중요]" 처럼 붙고, 게시판 목록에서는 색 있는 카드로 보인다.
public enum PostTag {
    NOTICE("공지", true),
    IMPORTANT("중요", true),
    EVENT("이벤트", true),
    GENERAL("일반게시판", false),
    ANONYMOUS("익명게시판", false);

    private final String label;
    private final boolean forNotice;

    PostTag(String label, boolean forNotice) {
        this.label = label;
        this.forNotice = forNotice;
    }

    public String label() {
        return label;
    }

    // 공지사항 카테고리 글에 달 수 있는 말머리인지
    public boolean isForNotice() {
        return forNotice;
    }

    public static PostTag defaultFor(boolean notice) {
        return notice ? NOTICE : GENERAL;
    }

    public static List<PostTag> allowedFor(boolean notice) {
        return notice ? List.of(NOTICE, IMPORTANT, EVENT) : List.of(GENERAL, ANONYMOUS);
    }

    // 요청에 말머리가 없으면 기본값, 있으면 그 카테고리에서 고를 수 있는 것인지 확인한다
    public static PostTag resolve(PostTag requested, boolean notice) {
        if (requested == null) return defaultFor(notice);
        if (requested.isForNotice() != notice) {
            throw new IllegalArgumentException("이 게시판에서 고를 수 없는 카테고리입니다: " + requested.label());
        }
        return requested;
    }
}
