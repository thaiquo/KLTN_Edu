package iuh.fit.learning_service.controller;

import iuh.fit.learning_service.config.security.LearningUserPrincipal;
import iuh.fit.learning_service.dto.TutorReviewDtos;
import iuh.fit.learning_service.exception.ForbiddenException;
import iuh.fit.learning_service.service.TutorReviewService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TutorReviewControllerTest {

    @Mock
    private TutorReviewService tutorReviewService;

    @InjectMocks
    private TutorReviewController tutorReviewController;

    @Test
    void accountWithStudentRoleMustStillActivateStudentContext() {
        Authentication authentication = authentication(501L, "TUTOR");

        assertThatThrownBy(() -> tutorReviewController.getMyReviewStatus(authentication, 100L))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("vai trò Học viên");
        verifyNoInteractions(tutorReviewService);
    }

    @Test
    void activeStudentContextUsesAuthenticatedUserId() {
        Authentication authentication = authentication(501L, "STUDENT");
        TutorReviewDtos.MyReviewStatusResponse expected =
                new TutorReviewDtos.MyReviewStatusResponse(false, false, "Chưa đủ điều kiện", null);
        when(tutorReviewService.getMyReviewStatus(100L, 501L)).thenReturn(expected);

        TutorReviewDtos.MyReviewStatusResponse response =
                tutorReviewController.getMyReviewStatus(authentication, 100L);

        assertThat(response).isSameAs(expected);
        verify(tutorReviewService).getMyReviewStatus(100L, 501L);
    }

    private Authentication authentication(Long userId, String activeRole) {
        LearningUserPrincipal principal = new LearningUserPrincipal("student@example.com", userId, activeRole);
        return new UsernamePasswordAuthenticationToken(
                principal,
                null,
                List.of(
                        new SimpleGrantedAuthority("ROLE_STUDENT"),
                        new SimpleGrantedAuthority("ROLE_TUTOR")
                )
        );
    }
}
