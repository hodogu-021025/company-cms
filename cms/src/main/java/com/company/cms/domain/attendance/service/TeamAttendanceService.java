package com.company.cms.domain.attendance.service;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.AttendanceSummary;
import com.company.cms.domain.attendance.dto.TeamAttendanceResponse;
import com.company.cms.domain.attendance.dto.TeamMemberRow;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.repository.LeaveRequestRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.service.UserDepartmentLookup;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// 팀 근태: 팀장은 자기 부서 사람들, 관리자는 전체의 오늘 상태와 한 달 요약을 본다.
// 사람 수와 관계없이 쿼리 3~5개: 사람 목록, 그 달 기록, 그 달 휴가 (+ 다른 달을 볼 때 오늘 기록·휴가)
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TeamAttendanceService {

    public static final String NOT_ALLOWED_MESSAGE = "팀 근태는 팀장과 관리자만 볼 수 있습니다.";
    static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_MANAGER", "ROLE_ADMIN");

    private final UserRepository userRepository;
    private final AttendanceRecordRepository recordRepository;
    private final LeaveRequestRepository leaveRepository;
    private final UserDepartmentLookup departmentLookup;
    private final Clock clock;

    public TeamAttendanceResponse team(AuthenticatedUser me, YearMonth month, String department) {
        List<TeamMemberRow> people;
        if (me.isAdmin()) {
            people = department == null || department.isBlank()
                    ? userRepository.findTeamMemberRows(STAFF_ROLES)
                    : userRepository.findTeamMemberRowsByDepartment(STAFF_ROLES, department);
        } else if (me.isManager()) {
            String mine = departmentLookup.departmentOf(me.userId());
            people = mine == null ? List.of() : userRepository.findTeamMemberRowsByDepartment(STAFF_ROLES, mine);
        } else {
            throw new AccessDeniedException(NOT_ALLOWED_MESSAGE);
        }

        LocalDate today = LocalDate.now(clock);
        List<String> departments = me.isAdmin()
                ? userRepository.findTeamMemberRows(STAFF_ROLES).stream().map(TeamMemberRow::department).filter(d -> d != null && !d.isBlank()).distinct().sorted().toList()
                : people.stream().map(TeamMemberRow::department).filter(d -> d != null).distinct().toList();
        if (people.isEmpty()) {
            return new TeamAttendanceResponse(month.toString(), today, me.isAdmin(), departments, List.of());
        }

        List<Long> ids = people.stream().map(TeamMemberRow::id).toList();
        LocalDate from = month.atDay(1);
        LocalDate to = month.atEndOfMonth();
        Map<Long, List<AttendanceRecord>> recordsByUser = recordRepository.findAllByUserIdInAndWorkDateBetween(ids, from, to).stream()
                .collect(Collectors.groupingBy(r -> r.getUser().getId()));
        List<LeaveRequest> monthLeaves = leaveRepository.findApprovedBetweenForUsers(ids, from, to);

        // 오늘 기록·휴가: 보고 있는 달에 오늘이 들어 있으면 위에서 읽은 것을 쓰고, 아니면 따로 읽는다
        boolean todayInMonth = YearMonth.from(today).equals(month);
        Map<Long, AttendanceRecord> todayRecords = new HashMap<>();
        (todayInMonth
                ? recordsByUser.values().stream().flatMap(List::stream).filter(r -> r.getWorkDate().equals(today)).toList()
                : recordRepository.findAllByUserIdInAndWorkDateBetween(ids, today, today))
                .forEach(r -> todayRecords.put(r.getUser().getId(), r));
        Set<Long> onLeaveToday = (todayInMonth ? monthLeaves : leaveRepository.findApprovedBetweenForUsers(ids, today, today)).stream()
                .filter(l -> !l.getStartDate().isAfter(today) && !l.getEndDate().isBefore(today))
                .map(l -> l.getUser().getId())
                .collect(Collectors.toSet());

        Map<Long, List<LeaveRequest>> leavesByUser = monthLeaves.stream().collect(Collectors.groupingBy(l -> l.getUser().getId()));
        List<TeamAttendanceResponse.Member> members = new ArrayList<>();
        for (TeamMemberRow person : people) {
            List<AttendanceRecord> records = recordsByUser.getOrDefault(person.id(), List.of());
            // 결근에서 빼는 날: 기록이 있는 날과 승인된 휴가 날 (개인 근태와 같은 계산)
            Set<LocalDate> excused = new HashSet<>();
            records.forEach(r -> excused.add(r.getWorkDate()));
            for (LeaveRequest leave : leavesByUser.getOrDefault(person.id(), List.of())) {
                for (LocalDate d = leave.getStartDate(); !d.isAfter(leave.getEndDate()); d = d.plusDays(1)) excused.add(d);
            }
            int absent = AttendanceRules.countAbsentDays(month, person.createdAt().toLocalDate(), today, excused);
            AttendanceSummary summary = AttendanceSummary.of(records).withAbsentDays(absent);
            members.add(new TeamAttendanceResponse.Member(person.id(), person.fullName(), person.department(),
                    todayOf(todayRecords.get(person.id()), onLeaveToday.contains(person.id()), today), summary));
        }
        return new TeamAttendanceResponse(month.toString(), today, me.isAdmin(), departments, members);
    }

    private static TeamAttendanceResponse.Today todayOf(AttendanceRecord record, boolean onLeave, LocalDate today) {
        if (record == null) {
            String state = onLeave ? "LEAVE" : AttendanceRules.isWorkday(today) ? "BEFORE" : "OFF";
            return new TeamAttendanceResponse.Today(state, null, null, null);
        }
        String state = record.isOvertimeRunning() ? "OVERTIME" : record.isClockedOut() ? "DONE" : "WORKING";
        return new TeamAttendanceResponse.Today(state, record.getClockIn(), record.getClockOut(), record.getStatus());
    }
}
