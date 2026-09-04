package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;

public record CategoryResponse(Long id, String name, String slug, CategoryAccessLevel accessLevel, boolean active, int sortOrder) {

    public static CategoryResponse from(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getSlug(),
                category.getAccessLevel(),
                category.isActive(),
                category.getSortOrder());
    }
}
