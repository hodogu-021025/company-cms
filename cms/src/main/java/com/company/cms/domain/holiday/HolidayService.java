package com.company.cms.domain.holiday;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

// 공휴일 표 관리: DB(holidays)를 서버 안의 표(Holidays)로 올리고, 관리자 입력과 공공데이터포털 가져오기를 받는다
@Service
@RequiredArgsConstructor
public class HolidayService {

    private static final Logger log = LoggerFactory.getLogger(HolidayService.class);

    private final HolidayEntryRepository repository;
    private final HolidayApiClient apiClient;
    private final Clock clock;

    // 서버가 켜지면 DB 의 표를 올린다. 키가 있고 내년이 비어 있으면 바로 가져온다 (연말 배포 직후에도 달력이 비지 않게)
    @EventListener(ApplicationReadyEvent.class)
    public void loadOnStartup() {
        reload();
        int next = LocalDate.now(clock).getYear() + 1;
        if (apiClient.isConfigured() && !hasYear(next)) {
            try {
                importYear(next);
            } catch (RuntimeException e) {
                log.warn("{}년 공휴일을 가져오지 못했습니다: {}", next, e.getMessage());
            }
        }
    }

    // 매달 1일 04:00 에 올해와 내년을 가져온다 (임시공휴일·대체공휴일이 새로 고시되는 것을 따라간다). 키가 없으면 아무것도 하지 않는다
    public void syncMonthly() {
        if (!apiClient.isConfigured()) return;
        int year = LocalDate.now(clock).getYear();
        for (int y : new int[] {year, year + 1}) {
            try {
                importYear(y);
            } catch (RuntimeException e) {
                log.warn("{}년 공휴일을 가져오지 못했습니다: {}", y, e.getMessage());
            }
        }
    }

    @Transactional(readOnly = true)
    public List<HolidayEntry> list(int year) {
        return repository.findAllByDateBetweenOrderByDateAsc(LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
    }

    public boolean apiConfigured() {
        return apiClient.isConfigured();
    }

    // 관리자가 한 날을 넣거나 이름을 바꾼다 (이미 있는 날이면 이름만 바꾸고 관리자 입력으로 표시)
    @Transactional
    public HolidayEntry save(LocalDate date, String name) {
        String cleaned = name == null ? "" : name.strip();
        if (cleaned.isEmpty()) throw new IllegalArgumentException("공휴일 이름을 입력해주세요.");
        if (cleaned.length() > 50) throw new IllegalArgumentException("공휴일 이름은 50자까지입니다.");
        LocalDateTime now = LocalDateTime.now(clock);
        HolidayEntry entry = repository.findById(date).orElse(null);
        if (entry == null) entry = repository.save(new HolidayEntry(date, cleaned, HolidayEntry.MANUAL, now));
        else entry.rename(cleaned, HolidayEntry.MANUAL, now);
        repository.flush();
        // 서버 안의 공휴일 표는 저장이 확정된 뒤에 바꾼다 (되돌려진 변경이 표에만 남지 않게)
        com.company.cms.common.tx.AfterTransaction.afterCommit(this::reload);
        return entry;
    }

    @Transactional
    public void delete(LocalDate date) {
        HolidayEntry entry = repository.findById(date).orElseThrow(() -> new EntityNotFoundException("그 날은 공휴일로 등록돼 있지 않습니다."));
        repository.delete(entry);
        repository.flush();
        // 서버 안의 공휴일 표는 저장이 확정된 뒤에 바꾼다 (되돌려진 변경이 표에만 남지 않게)
        com.company.cms.common.tx.AfterTransaction.afterCommit(this::reload);
    }

    // 공공데이터포털에서 그 해를 가져와 넣는다. 이미 있는 날은 이름만 맞추고, 관리자가 넣은 날은 건드리지 않는다.
    // 가져온 목록에 없는 날은 지우지 않는다 (관리자가 넣은 회사 휴일일 수 있다). 넣거나 바꾼 수를 돌려준다
    @Transactional
    public int importYear(int year) {
        List<Holidays.Holiday> fetched = apiClient.fetch(year);
        LocalDateTime now = LocalDateTime.now(clock);
        Map<LocalDate, HolidayEntry> existing = list(year).stream().collect(Collectors.toMap(HolidayEntry::getDate, e -> e));
        int changed = 0;
        for (Holidays.Holiday h : fetched) {
            HolidayEntry entry = existing.get(h.date());
            if (entry == null) {
                repository.save(new HolidayEntry(h.date(), h.name(), HolidayEntry.API, now));
                changed++;
            } else if (HolidayEntry.API.equals(entry.getSource()) && !entry.getName().equals(h.name())) {
                entry.rename(h.name(), HolidayEntry.API, now);
                changed++;
            }
        }
        repository.flush();
        // 서버 안의 공휴일 표는 저장이 확정된 뒤에 바꾼다 (되돌려진 변경이 표에만 남지 않게)
        com.company.cms.common.tx.AfterTransaction.afterCommit(this::reload);
        log.info("{}년 공휴일 {}건을 공공데이터포털에서 가져왔습니다 (새로 넣거나 바꾼 것 {}건).", year, fetched.size(), changed);
        return changed;
    }

    private boolean hasYear(int year) {
        return repository.existsByDateBetween(LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
    }

    // DB 의 표 전체를 서버 안의 표로 올린다 (공휴일은 해마다 스무 날 남짓이라 통째로 읽어도 가볍다)
    @Transactional(readOnly = true)
    public void reload() {
        Map<LocalDate, String> all = new TreeMap<>();
        for (HolidayEntry e : repository.findAll()) all.put(e.getDate(), e.getName());
        Holidays.replaceAll(all);
    }
}
