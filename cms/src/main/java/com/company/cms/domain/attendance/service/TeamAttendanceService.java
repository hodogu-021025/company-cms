package com.company.cms.domain.attendance.service;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.AttendanceDay;
import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.AttendanceSummary;
import com.company.cms.domain.attendance.dto.MonthlyAttendanceResponse;
import com.company.cms.domain.attendance.dto.TeamAttendanceResponse;
import com.company.cms.domain.attendance.dto.TeamMemberRow;
import com.company.cms.domain.attendance.dto.TeamRecordRow;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.department.entity.Department;
import com.company.cms.domain.department.repository.DepartmentRepository;
import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveType;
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
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

// 팀 근태: 팀장은 자기 부서 사람들, 관리자는 전체의 오늘 상태와 한 달 요약을 본다.
// 사람 수와 관계없이 쿼리 3~5개: 사람 목록, 그 달 기록(필요한 열만), 그 달 휴가
// (+ 관리자가 부서로 거를 때 부서 이름 목록, 다른 달을 볼 때 오늘 기록·휴가)
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TeamAttendanceService {

    public static final String NOT_ALLOWED_MESSAGE = "팀 근태는 팀장과 관리자만 볼 수 있습니다.";
    public static final String OTHER_TEAM_MESSAGE = "같은 부서 사람의 근태만 볼 수 있습니다.";
    static final Set<String> STAFF_ROLES = Set.of("ROLE_EMPLOYEE", "ROLE_MANAGER", "ROLE_ADMIN");

    private final UserRepository userRepository;
    private final AttendanceRecordRepository recordRepository;
    private final LeaveRequestRepository leaveRepository;
    private final DepartmentRepository departmentRepository;
    private final UserDepartmentLookup departmentLookup;
    private final AttendanceService attendanceService;
    private final Clock clock;

    public TeamAttendanceResponse team(AuthenticatedUser me, YearMonth month, String department) {
        List<TeamMemberRow> people;
        List<String> departments;
        boolean filtered = department != null && !department.isBlank();
        if (me.isAdmin()) {
            if (filtered) {
                people = userRepository.findTeamMemberRowsByDepartment(STAFF_ROLES, department);
                // 부서 고르기 목록은 부서 표의 이름만 (전 직원을 한 번 더 읽지 않는다)
                departments = departmentRepository.findAllByOrderByNameAsc().stream().map(Department::getName).toList();
            } else {
                people = userRepository.findTeamMemberRows(STAFF_ROLES);
                departments = departmentsOf(people);
            }
        } else if (me.isManager()) {
            String mine = departmentLookup.departmentOf(me.userId());
            people = mine == null ? List.of() : userRepository.findTeamMemberRowsByDepartment(STAFF_ROLES, mine);
            departments = departmentsOf(people);
        } else {
            throw new AccessDeniedException(NOT_ALLOWED_MESSAGE);
        }

        LocalDate today = LocalDate.now(clock);
        if (people.isEmpty()) {
            return new TeamAttendanceResponse(month.toString(), today, me.isAdmin(), departments, List.of());
        }

        List<Long> ids = people.stream().map(TeamMemberRow::id).toList();
        LocalDate from = month.atDay(1);
        LocalDate to = month.atEndOfMonth();
        Map<Long, List<TeamRecordRow>> recordsByUser = recordRepository.findRowsBetween(ids, from, to).stream()
                .collect(Collectors.groupingBy(TeamRecordRow::userId));
        List<LeaveRequest> monthLeaves = leaveRepository.findApprovedBetweenForUsers(ids, from, to);

        // 오늘 기록·휴가: 보고 있는 달에 오늘이 들어 있으면 위에서 읽은 것을 쓰고, 아니면 따로 읽는다
        boolean todayInMonth = YearMonth.from(today).equals(month);
        Map<Long, TeamRecordRow> todayRecords = new HashMap<>();
        (todayInMonth
                ? recordsByUser.values().stream().flatMap(List::stream).filter(r -> r.workDate().equals(today)).toList()
                : recordRepository.findRowsBetween(ids, today, today))
                .forEach(r -> todayRecords.put(r.userId(), r));
        // 오늘 기록이 없는데 어제 기록이 아직 열려 있으면(자정을 넘겨 일하는 중, 끝나지 않은 초과 근무) 그 기록으로 오늘 상태를 보인다.
        // 어제가 보고 있는 달에 들어 있으면 위에서 읽은 것을, 아니면 따로 읽는다
        LocalDate yesterday = today.minusDays(1);
        (YearMonth.from(yesterday).equals(month)
                ? recordsByUser.values().stream().flatMap(List::stream).filter(r -> r.workDate().equals(yesterday)).toList()
                : recordRepository.findRowsBetween(ids, yesterday, yesterday))
                .stream()
                .filter(r -> !r.isClockedOut() || r.isOvertimeRunning())
                .forEach(r -> todayRecords.putIfAbsent(r.userId(), r));
        // 오늘 휴가 중인 사람과 그 종류 (같은 날 휴가가 둘이면 먼저 읽은 것)
        Map<Long, LeaveType> leaveToday = (todayInMonth ? monthLeaves : leaveRepository.findApprovedBetweenForUsers(ids, today, today)).stream()
                .filter(l -> !l.getStartDate().isAfter(today) && !l.getEndDate().isBefore(today))
                .collect(Collectors.toMap(l -> l.getUser().getId(), LeaveRequest::getType, (first, second) -> first));

        Map<Long, List<LeaveRequest>> leavesByUser = monthLeaves.stream().collect(Collectors.groupingBy(l -> l.getUser().getId()));
        List<TeamAttendanceResponse.Member> members = new ArrayList<>();
        for (TeamMemberRow person : people) {
            List<TeamRecordRow> records = recordsByUser.getOrDefault(person.id(), List.of());
            // 결근에서 빼는 날: 기록이 있는 날과 승인된 휴가 날 (개인 근태와 같은 계산 — 반차는 빼지 않는다)
            Set<LocalDate> excused = new HashSet<>();
            records.forEach(r -> excused.add(r.workDate()));
            for (LeaveRequest leave : leavesByUser.getOrDefault(person.id(), List.of())) {
                if (leave.getType().isHalfDay()) continue;
                for (LocalDate d = leave.getStartDate(); !d.isAfter(leave.getEndDate()); d = d.plusDays(1)) excused.add(d);
            }
            int absent = AttendanceRules.countAbsentDays(month, person.createdAt().toLocalDate(), today, excused);
            AttendanceSummary summary = AttendanceSummary.of(records).withAbsentDays(absent);
            members.add(new TeamAttendanceResponse.Member(person.id(), person.fullName(), person.department(),
                    todayOf(todayRecords.get(person.id()), leaveToday.get(person.id()), today), summary));
        }
        return new TeamAttendanceResponse(month.toString(), today, me.isAdmin(), departments, members);
    }

    // 팀 근태 표에서 한 사람을 펼쳤을 때: 그 사람의 그 달 날짜별 기록 (개인 근태 화면과 같은 응답).
    // 관리자는 누구든, 팀장은 같은 부서 사람만
    public MonthlyAttendanceResponse member(AuthenticatedUser me, Long userId, YearMonth month) {
        if (!me.isAdmin()) {
            if (!me.isManager()) throw new AccessDeniedException(NOT_ALLOWED_MESSAGE);
            String mine = departmentLookup.departmentOf(me.userId());
            if (mine == null || !Objects.equals(mine, departmentLookup.departmentOf(userId))) {
                throw new AccessDeniedException(OTHER_TEAM_MESSAGE);
            }
        }
        return attendanceService.month(userId, month);
    }

    private static List<String> departmentsOf(List<TeamMemberRow> people) {
        return people.stream().map(TeamMemberRow::department).filter(d -> d != null && !d.isBlank()).distinct().sorted().toList();
    }

    private static TeamAttendanceResponse.Today todayOf(AttendanceDay record, LeaveType leaveType, LocalDate today) {
        if (record == null) {
            String state = leaveType != null ? "LEAVE" : AttendanceRules.isWorkday(today) ? "BEFORE" : "OFF";
            return new TeamAttendanceResponse.Today(state, null, null, null, leaveType);
        }
        String state = record.isOvertimeRunning() ? "OVERTIME" : record.isClockedOut() ? "DONE" : "WORKING";
        return new TeamAttendanceResponse.Today(state, record.getClockIn(), record.getClockOut(), record.getStatus(), leaveType);
    }
}
