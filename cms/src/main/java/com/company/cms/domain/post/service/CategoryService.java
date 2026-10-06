package com.company.cms.domain.post.service;

import com.company.cms.domain.post.dto.CategoryResponse;
import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.repository.CategoryRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categoryRepository;

    @Transactional
    @CacheEvict(cacheNames = {"categories", "categoryIds"}, allEntries = true)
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
    @CacheEvict(cacheNames = {"categories", "categoryIds"}, allEntries = true)
    public void updateCategory(Long categoryId, String name, String slug, CategoryAccessLevel accessLevel, int sortOrder, boolean isAdmin) {
        assertAdmin(isAdmin);

        Category category = findCategory(categoryId);
        if (PROTECTED_SLUGS.contains(category.getSlug()) && !category.getSlug().equals(slug)) {
            throw new IllegalArgumentException(PROTECTED_MESSAGE);
        }

        // 슬러그가 기존과 다르게 변경되었을 때만 중복 검사 수행
        if (!category.getSlug().equals(slug) && categoryRepository.existsBySlug(slug)) {
            throw new IllegalArgumentException("이미 사용 중인 슬러그입니다: " + slug);
        }

        category.updateCategory(name, slug, accessLevel, sortOrder);
    }

    // 활성 카테고리 전체(권한으로 거르기 전, 컨트롤러가 고른다). 카테고리는 거의 바뀌지 않는데 목록·글쓰기 화면이 매번 읽으므로
    // 캐시한다. 관리자가 바꾸면 아래 @CacheEvict 가 지운다 (categoryIds 는 PostService.categoryIdBySlug 의 캐시)
    @Cacheable(cacheNames = "categories")
    public List<CategoryResponse> activeCategoryList() {
        return categoryRepository.findByIsActiveTrueOrderBySortOrderAsc().stream().map(CategoryResponse::from).toList();
    }

    public List<Category> listAllCategories(boolean isAdmin) {
        assertAdmin(isAdmin);
        return categoryRepository.findAllByOrderBySortOrderAsc();
    }

    @Transactional
    @CacheEvict(cacheNames = {"categories", "categoryIds"}, allEntries = true)
    public void activate(Long categoryId, boolean isAdmin) {
        assertAdmin(isAdmin);
        findCategory(categoryId).activate();
    }

    @Transactional
    @CacheEvict(cacheNames = {"categories", "categoryIds"}, allEntries = true)
    public void deactivate(Long categoryId, boolean isAdmin) {
        assertAdmin(isAdmin);
        Category category = findCategory(categoryId);
        if (PROTECTED_SLUGS.contains(category.getSlug())) {
            throw new IllegalArgumentException(PROTECTED_MESSAGE);
        }
        category.deactivate();
    }

    // 화면과 서버가 주소(slug)로 찾는 핵심 게시판: 공지사항, 사내게시판. 주소를 바꾸거나 끄면 그 화면이 통째로 비어 막는다
    public static final java.util.Set<String> PROTECTED_SLUGS = java.util.Set.of(PostService.NOTICE_CATEGORY_SLUG, "employee-board");
    public static final String PROTECTED_MESSAGE = "공지사항·사내게시판은 주소를 바꾸거나 비활성화할 수 없습니다.";

    // 관리 기록에 남길 카테고리 이름
    public String nameOf(Long categoryId) {
        return categoryRepository.findById(categoryId).map(Category::getName).orElse("#" + categoryId);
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
