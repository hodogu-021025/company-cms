package com.company.cms.domain.post.service;

import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.repository.CategoryRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categoryRepository;

    @Transactional
    public Long createCategory(String name, String slug, CategoryAccessLevel accessLevel, int sortOrder, boolean isAdmin) {
        assertAdmin(isAdmin);

        if (categoryRepository.existsBySlug(slug)) {
            throw new IllegalArgumentException("이미 사용 중인 슬러그입니다: " + slug);
        }

        Category category = Category.builder()
                .name(name)
                .slug(slug)
                .accessLevel(accessLevel)
                .sortOrder(sortOrder)
                .build();

        return categoryRepository.save(category).getId();
    }

    @Transactional
    public void updateCategory(Long categoryId, String name, String slug, CategoryAccessLevel accessLevel, int sortOrder, boolean isAdmin) {
        assertAdmin(isAdmin);

        Category category = findCategory(categoryId);

        // 슬러그가 기존과 다르게 변경되었을 때만 중복 검사 수행
        if (!category.getSlug().equals(slug) && categoryRepository.existsBySlug(slug)) {
            throw new IllegalArgumentException("이미 사용 중인 슬러그입니다: " + slug);
        }

        category.updateCategory(name, slug, accessLevel, sortOrder);
    }

    public List<Category> listActiveCategories(Set<String> viewerRoles) {
        return categoryRepository.findByIsActiveTrueOrderBySortOrderAsc().stream()
                .filter(category -> CategoryAccessPolicy.isReadable(category.getAccessLevel(), viewerRoles))
                .toList();
    }

    public List<Category> listAllCategories(boolean isAdmin) {
        assertAdmin(isAdmin);
        return categoryRepository.findAllByOrderBySortOrderAsc();
    }

    @Transactional
    public void activate(Long categoryId, boolean isAdmin) {
        assertAdmin(isAdmin);
        findCategory(categoryId).activate();
    }

    @Transactional
    public void deactivate(Long categoryId, boolean isAdmin) {
        assertAdmin(isAdmin);
        findCategory(categoryId).deactivate();
    }

    private Category findCategory(Long categoryId) {
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new EntityNotFoundException("카테고리를 찾을 수 없습니다."));
    }

    private void assertAdmin(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }
    }
}
