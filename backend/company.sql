-- Sample data for a made-up company called Nila Software.
-- Running this again resets only the "company" schema. Your app tables are safe.
DROP SCHEMA IF EXISTS company CASCADE;
CREATE SCHEMA company;

CREATE TABLE company.employees (
    id INT PRIMARY KEY,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    job_title TEXT NOT NULL,
    joined_on DATE NOT NULL
);

CREATE TABLE company.projects (
    id INT PRIMARY KEY,
    name TEXT NOT NULL,
    client TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'on_hold')),
    manager_id INT NOT NULL REFERENCES company.employees(id),
    start_date DATE NOT NULL,
    end_date DATE
);

CREATE TABLE company.timesheets (
    id SERIAL PRIMARY KEY,
    employee_id INT NOT NULL REFERENCES company.employees(id),
    project_id INT NOT NULL REFERENCES company.projects(id),
    work_date DATE NOT NULL,
    hours NUMERIC(4, 1) NOT NULL CHECK (hours > 0 AND hours <= 12)
);

CREATE TABLE company.sales (
    id SERIAL PRIMARY KEY,
    sale_date DATE NOT NULL,
    client TEXT NOT NULL,
    product TEXT NOT NULL,
    amount_inr INT NOT NULL CHECK (amount_inr > 0)
);

INSERT INTO company.employees VALUES
    (1, 'Ravi Kumar', 'Engineering', 'Software Engineer', '2023-06-12'),
    (2, 'Sneha Reddy', 'Engineering', 'Engineering Manager', '2020-02-03'),
    (3, 'Arjun Mehta', 'Engineering', 'Backend Developer', '2024-01-15'),
    (4, 'Priya Nair', 'Engineering', 'Frontend Developer', '2024-07-01'),
    (5, 'Kiran Rao', 'Engineering', 'QA Engineer', '2022-09-19'),
    (6, 'Meena Iyer', 'HR', 'HR Manager', '2019-11-04'),
    (7, 'Farhan Ali', 'HR', 'HR Executive', '2025-03-10'),
    (8, 'Divya Sharma', 'Sales', 'Sales Manager', '2021-05-17'),
    (9, 'Rohit Das', 'Sales', 'Sales Executive', '2023-08-21'),
    (10, 'Anita Joseph', 'Finance', 'Finance Manager', '2018-04-09'),
    (11, 'Vikram Singh', 'Finance', 'Accountant', '2022-12-05'),
    (12, 'Lakshmi Devi', 'Engineering', 'Data Engineer', '2026-06-01');

INSERT INTO company.projects VALUES
    (1, 'Hospital Portal', 'CareWell Hospitals', 'active', 2, '2026-03-02', NULL),
    (2, 'Inventory App', 'FreshMart', 'active', 2, '2026-05-11', NULL),
    (3, 'Payroll Upgrade', 'Internal', 'completed', 10, '2026-01-05', '2026-08-28'),
    (4, 'School Website', 'Sunrise School', 'completed', 2, '2026-02-09', '2026-06-30'),
    (5, 'Delivery Tracker', 'QuickShip', 'active', 2, '2026-07-20', NULL),
    (6, 'Loan Dashboard', 'City Bank', 'on_hold', 2, '2026-08-03', NULL),
    (7, 'Sales Reports', 'Internal', 'active', 8, '2026-09-14', NULL),
    (8, 'Booking System', 'Hill View Hotels', 'active', 2, '2026-10-05', NULL);

-- One row per person for every working day in October and November 2026.
INSERT INTO company.timesheets (employee_id, project_id, work_date, hours)
SELECT team.employee_id, team.project_id, work_day::date, team.hours
FROM (VALUES (1, 1, 8), (3, 2, 8), (4, 5, 7), (5, 1, 6), (12, 7, 8))
    AS team (employee_id, project_id, hours)
CROSS JOIN generate_series('2026-10-01'::date, '2026-11-30'::date, interval '1 day') AS work_day
WHERE extract(isodow FROM work_day) <= 5;

INSERT INTO company.sales (sale_date, client, product, amount_inr) VALUES
    ('2026-09-08', 'FreshMart', 'Support Plan', 120000),
    ('2026-09-17', 'CareWell Hospitals', 'Custom Software', 450000),
    ('2026-09-25', 'QuickShip', 'Custom Software', 380000),
    ('2026-10-06', 'Hill View Hotels', 'Custom Software', 520000),
    ('2026-10-13', 'CareWell Hospitals', 'Support Plan', 150000),
    ('2026-10-21', 'Sunrise School', 'Support Plan', 60000),
    ('2026-10-29', 'FreshMart', 'Custom Software', 270000),
    ('2026-11-04', 'QuickShip', 'Support Plan', 110000),
    ('2026-11-12', 'CareWell Hospitals', 'Custom Software', 640000),
    ('2026-11-19', 'City Bank', 'Training', 90000),
    ('2026-11-26', 'Hill View Hotels', 'Support Plan', 130000);
