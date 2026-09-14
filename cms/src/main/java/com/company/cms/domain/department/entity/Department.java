package com.company.cms.domain.department.entity;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 부서. 사용자 쪽에는 이름(문자열)으로 연결된다 (users.department)
@Entity
@Table(name = "departments")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Department extends BaseTimeEntity {

    public static final int MAX_NAME = 50;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "department_id")
    private Long id;

    @Column(name = "name", length = MAX_NAME, nullable = false, unique = true)
    private String name;

    public Department(String name) {
        this.name = name;
    }

    public void rename(String name) {
        this.name = name;
    }
}
