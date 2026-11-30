/**
 * Five rail stations A to E on top of the shared fixture, for
 * `serveFixture({ sql: RAIL_SQL })`. Times are seconds after the service
 * day's origin; S1 (Sun to Thu) and the 2026-08-21..2026-09-20 window come
 * from `fixture.ts`.
 *
 *   Line 1 (RL1)  A 08:00/08:30/09:00/09:30 and 25:10 (the next calendar
 *                 day's 01:10) -> B +10 min -> C +20 min
 *   Line 2 (RL2)  C 08:24 -> D 08:40 (4 min after the 08:00 reaches C)
 *                 C 08:52 -> D 09:08 (2 min after the 08:30: too tight)
 *   Line 3 (RL3)  D 08:45 -> E 09:00 (A to E is 08:00, 2 transfers)
 *   RL4           A 07:55 -> D 09:30, slow direct
 *   RL5           A 07:50 -> B 08:20 -> D 09:35, beaten by RL4 outright
 *   SR_SAT        one Saturday-only Line 1 run, A 12:00 -> C 12:20
 *   RL6, RL7      a late-night detour: RL6 A 23:50 -> B 24:00, then RL7
 *                 B 24:10 -> A 24:20 -> C 24:40, back through A
 *   RL8, RL9      an overtake: RL8 local A 13:00 -> B 13:30 -> C 13:50,
 *                 RL9 express A 13:05 -> B 13:15
 *   SR_DST        Sat 2026-10-24 and Sun 2026-10-25 (clocks go back at
 *                 02:00 on the Sunday: a 25 hour day), Line 1 runs at 23:30
 *                 and 24:30, A -> C in 20 min
 *
 * Train numbers equal the trip_ref, as `trip_headsign` (the real feed's
 * rail convention). Every station has an English translation.
 */
export const RAIL_SQL = `
  INSERT INTO routes VALUES ('RL1','2','','קו 1','901',2,NULL);
  INSERT INTO routes VALUES ('RL2','2','','קו 2','902',2,NULL);
  INSERT INTO routes VALUES ('RL3','2','','קו 3','903',2,NULL);
  INSERT INTO routes VALUES ('RL4','2','','איטית','904',2,NULL);
  INSERT INTO routes VALUES ('RL5','2','','עוקפת','905',2,NULL);
  INSERT INTO routes VALUES ('RL6','2','','יציאה','906',2,NULL);
  INSERT INTO routes VALUES ('RL7','2','','חזרה','907',2,NULL);
  INSERT INTO routes VALUES ('RL8','2','','מאסף','908',2,NULL);
  INSERT INTO routes VALUES ('RL9','2','','מהיר','909',2,NULL);

  INSERT INTO stops VALUES (201,'9001','9001','אלון',NULL,32.10,34.80,0,NULL,'z1');
  INSERT INTO stops VALUES (202,'9002','9002','בנימינה',NULL,32.20,34.85,0,NULL,'z1');
  INSERT INTO stops VALUES (203,'9003','9003','כרמל',NULL,32.30,34.90,0,NULL,'z1');
  INSERT INTO stops VALUES (204,'9004','9004','דימונה',NULL,32.40,34.95,0,NULL,'z1');
  INSERT INTO stops VALUES (205,'9005','9005','אילת',NULL,32.50,35.00,0,NULL,'z1');

  INSERT INTO translations VALUES ('אלון','EN','Alon');
  INSERT INTO translations VALUES ('בנימינה','EN','Binyamina');
  INSERT INTO translations VALUES ('כרמל','EN','Carmel');
  INSERT INTO translations VALUES ('דימונה','EN','Dimona');
  INSERT INTO translations VALUES ('אילת','EN','Eilat');

  INSERT INTO calendar VALUES ('SR_SAT',0,0,0,0,0,0,1,20260821,20260920);
  INSERT INTO calendar VALUES ('SR_DST',1,0,0,0,0,0,1,20261024,20261025);

  INSERT INTO trips VALUES (301,'RT301','RL1','S1','301',0,NULL,0);
  INSERT INTO trips VALUES (302,'RT302','RL1','S1','302',0,NULL,0);
  INSERT INTO trips VALUES (303,'RT303','RL1','S1','303',0,NULL,0);
  INSERT INTO trips VALUES (304,'RT304','RL1','S1','304',0,NULL,0);
  INSERT INTO trips VALUES (305,'RT305','RL1','S1','305',0,NULL,0);
  INSERT INTO trips VALUES (306,'RT306','RL1','SR_SAT','306',0,NULL,0);
  INSERT INTO trips VALUES (311,'RT311','RL2','S1','311',0,NULL,0);
  INSERT INTO trips VALUES (312,'RT312','RL2','S1','312',0,NULL,0);
  INSERT INTO trips VALUES (321,'RT321','RL3','S1','321',0,NULL,0);
  INSERT INTO trips VALUES (331,'RT331','RL4','S1','331',0,NULL,0);
  INSERT INTO trips VALUES (341,'RT341','RL5','S1','341',0,NULL,0);
  INSERT INTO trips VALUES (351,'RT351','RL6','S1','351',0,NULL,0);
  INSERT INTO trips VALUES (352,'RT352','RL7','S1','352',0,NULL,0);
  INSERT INTO trips VALUES (371,'RT371','RL8','S1','371',0,NULL,0);
  INSERT INTO trips VALUES (372,'RT372','RL9','S1','372',0,NULL,0);
  INSERT INTO trips VALUES (361,'RT361','RL1','SR_DST','361',0,NULL,0);
  INSERT INTO trips VALUES (362,'RT362','RL1','SR_DST','362',0,NULL,0);

  INSERT INTO stop_times VALUES (301,201,1,28800,28800,0,1,0);
  INSERT INTO stop_times VALUES (301,202,2,29400,29400,0,0,0);
  INSERT INTO stop_times VALUES (301,203,3,30000,30000,1,0,0);
  INSERT INTO stop_times VALUES (302,201,1,30600,30600,0,1,0);
  INSERT INTO stop_times VALUES (302,202,2,31200,31200,0,0,0);
  INSERT INTO stop_times VALUES (302,203,3,31800,31800,1,0,0);
  INSERT INTO stop_times VALUES (303,201,1,32400,32400,0,1,0);
  INSERT INTO stop_times VALUES (303,202,2,33000,33000,0,0,0);
  INSERT INTO stop_times VALUES (303,203,3,33600,33600,1,0,0);
  INSERT INTO stop_times VALUES (304,201,1,34200,34200,0,1,0);
  INSERT INTO stop_times VALUES (304,202,2,34800,34800,0,0,0);
  INSERT INTO stop_times VALUES (304,203,3,35400,35400,1,0,0);
  INSERT INTO stop_times VALUES (305,201,1,90600,90600,0,1,0);
  INSERT INTO stop_times VALUES (305,202,2,91200,91200,0,0,0);
  INSERT INTO stop_times VALUES (305,203,3,91800,91800,1,0,0);
  INSERT INTO stop_times VALUES (306,201,1,43200,43200,0,1,0);
  INSERT INTO stop_times VALUES (306,202,2,43800,43800,0,0,0);
  INSERT INTO stop_times VALUES (306,203,3,44400,44400,1,0,0);
  INSERT INTO stop_times VALUES (311,203,1,30240,30240,0,1,0);
  INSERT INTO stop_times VALUES (311,204,2,31200,31200,1,0,0);
  INSERT INTO stop_times VALUES (312,203,1,31920,31920,0,1,0);
  INSERT INTO stop_times VALUES (312,204,2,32880,32880,1,0,0);
  INSERT INTO stop_times VALUES (321,204,1,31500,31500,0,1,0);
  INSERT INTO stop_times VALUES (321,205,2,32400,32400,1,0,0);
  INSERT INTO stop_times VALUES (331,201,1,28500,28500,0,1,0);
  INSERT INTO stop_times VALUES (331,204,2,34200,34200,1,0,0);
  INSERT INTO stop_times VALUES (341,201,1,28200,28200,0,1,0);
  INSERT INTO stop_times VALUES (341,202,2,30000,30000,0,0,0);
  INSERT INTO stop_times VALUES (341,204,3,34500,34500,1,0,0);
  INSERT INTO stop_times VALUES (351,201,1,85800,85800,0,1,0);
  INSERT INTO stop_times VALUES (351,202,2,86400,86400,1,0,0);
  INSERT INTO stop_times VALUES (352,202,1,87000,87000,0,1,0);
  INSERT INTO stop_times VALUES (352,201,2,87600,87600,0,0,0);
  INSERT INTO stop_times VALUES (352,203,3,88800,88800,1,0,0);
  INSERT INTO stop_times VALUES (371,201,1,46800,46800,0,1,0);
  INSERT INTO stop_times VALUES (371,202,2,48600,48600,0,0,0);
  INSERT INTO stop_times VALUES (371,203,3,49800,49800,1,0,0);
  INSERT INTO stop_times VALUES (372,201,1,47100,47100,0,1,0);
  INSERT INTO stop_times VALUES (372,202,2,47700,47700,1,0,0);
  INSERT INTO stop_times VALUES (361,201,1,88200,88200,0,1,0);
  INSERT INTO stop_times VALUES (361,202,2,88800,88800,0,0,0);
  INSERT INTO stop_times VALUES (361,203,3,89400,89400,1,0,0);
  INSERT INTO stop_times VALUES (362,201,1,84600,84600,0,1,0);
  INSERT INTO stop_times VALUES (362,202,2,85200,85200,0,0,0);
  INSERT INTO stop_times VALUES (362,203,3,85800,85800,1,0,0);
`;
