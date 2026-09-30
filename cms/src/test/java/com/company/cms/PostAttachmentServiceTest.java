package com.company.cms;

import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.PostAttachment;
import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostAttachmentRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.post.service.PostAttachmentService;
import com.company.cms.domain.post.service.PostService;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

// 업로드 경로는 test 프로필(application-test.yml)이 ./build/test-uploads 로 정해 준다.
// 여기서 같은 값을 다시 지정하면 이 클래스만 스프링 컨텍스트를 따로 띄워 테스트가 느려진다
@SpringBootTest
// MockMvc 를 쓰지 않아도 선언해 둔다. 이 선언이 없으면 이 클래스만 스프링 컨텍스트를 따로 띄워 테스트가 느려진다
@AutoConfigureMockMvc
class PostAttachmentServiceTest {

    @Autowired
    private PostService postService;
    @Autowired
    private PostAttachmentService postAttachmentService;
    @Autowired
    private PostAttachmentRepository postAttachmentRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private UserRepository userRepository;
    @Value("${file.upload-dir}")
    private String uploadDir;

    private User author;
    private User otherEmployee;
    private Category category;
    private Long postId;
    private final List<Long> createdPostIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        author = userRepository.save(User.builder()
                .username("attach_test_author")
                .passwordHash("hash")
                .fullName("작성자")
                .email("attach_test_author@example.com")
                .department("홍보")
                .build());

        otherEmployee = userRepository.save(User.builder()
                .username("attach_test_other")
                .passwordHash("hash")
                .fullName("다른직원")
                .email("attach_test_other@example.com")
                .department("총무")
                .build());

        category = categoryRepository.save(Category.builder()
                .name("공지사항")
                .slug("attach-test-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.PUBLIC)
                .sortOrder(1)
                .build());

        postId = postService.createPost(author.getId(), java.util.Set.of("ROLE_EMPLOYEE"), category.getId(), "제목", null, null, "내용", "요약", PostStatus.PUBLISHED);
        createdPostIds.add(postId);
    }

    @AfterEach
    void tearDown() {
        createdPostIds.forEach(postRepository::deleteById);
        createdPostIds.clear();
        categoryRepository.delete(category);
        userRepository.delete(author);
        userRepository.delete(otherEmployee);
    }

    @AfterAll
    static void cleanUpUploadDir() throws IOException {
        Path dir = Paths.get("build/test-uploads");
        if (Files.exists(dir)) {
            try (var walk = Files.walk(dir)) {
                walk.sorted(Comparator.reverseOrder()).forEach(path -> {
                    try {
                        Files.deleteIfExists(path);
                    } catch (IOException ignored) {
                    }
                });
            }
        }
    }

    @Test
    void 정상_업로드하면_파일이_저장되고_DB에_기록된다() {
        MockMultipartFile file = new MockMultipartFile("file", "hello.png", "image/png", "fake-image".getBytes());

        Long attachmentId = postAttachmentService.uploadAttachment(postId, author.getId(), false, file);

        PostAttachment attachment = postAttachmentRepository.findById(attachmentId).orElseThrow();
        assertEquals("hello.png", attachment.getOriginalFilename());
        Path storedPath = Paths.get(uploadDir).resolve(
                attachment.getStoredUrl().substring(attachment.getStoredUrl().lastIndexOf('/') + 1));
        assertTrue(Files.exists(storedPath));
    }

    @Test
    void 크기가_20MB를_초과하면_업로드되지_않는다() {
        byte[] tooLarge = new byte[20 * 1024 * 1024 + 1];
        MockMultipartFile file = new MockMultipartFile("file", "big.png", "image/png", tooLarge);

        assertThrows(IllegalArgumentException.class, () ->
                postAttachmentService.uploadAttachment(postId, author.getId(), false, file));
    }

    @Test
    void 허용되지_않는_확장자는_업로드되지_않는다() {
        MockMultipartFile file = new MockMultipartFile("file", "malware.exe", "application/octet-stream", "x".getBytes());

        assertThrows(IllegalArgumentException.class, () ->
                postAttachmentService.uploadAttachment(postId, author.getId(), false, file));
    }

    @Test
    void 작성자가_아니면_업로드할_수_없다() {
        MockMultipartFile file = new MockMultipartFile("file", "hello.png", "image/png", "fake-image".getBytes());

        assertThrows(AccessDeniedException.class, () ->
                postAttachmentService.uploadAttachment(postId, otherEmployee.getId(), false, file));
    }

    @Test
    void 관리자는_작성자가_아니어도_업로드할_수_있다() {
        MockMultipartFile file = new MockMultipartFile("file", "hello.png", "image/png", "fake-image".getBytes());

        Long attachmentId = postAttachmentService.uploadAttachment(postId, otherEmployee.getId(), true, file);

        assertTrue(postAttachmentRepository.findById(attachmentId).isPresent());
    }

    @Test
    void 삭제하면_실제_파일과_DB_레코드가_모두_제거된다() {
        MockMultipartFile file = new MockMultipartFile("file", "hello.png", "image/png", "fake-image".getBytes());
        Long attachmentId = postAttachmentService.uploadAttachment(postId, author.getId(), false, file);
        PostAttachment attachment = postAttachmentRepository.findById(attachmentId).orElseThrow();
        Path storedPath = Paths.get(uploadDir).resolve(
                attachment.getStoredUrl().substring(attachment.getStoredUrl().lastIndexOf('/') + 1));

        postAttachmentService.deleteAttachment(attachmentId, author.getId(), false);

        assertTrue(postAttachmentRepository.findById(attachmentId).isEmpty());
        assertFalse(Files.exists(storedPath));
    }
}
