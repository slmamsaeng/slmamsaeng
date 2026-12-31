import unittest
from datetime import timedelta
from scripts.sync_data import TODAY, norm_event, norm_benefit, norm_tour, region, safeurl, tidy_key
class TestData(unittest.TestCase):
    def test_key(self):
        k="ab12"*16;b="aB3+"*21+"xy=="
        for raw in (k,k[:30]+"\n"+k[30:],k+" "+k,"인증키: "+k," "+k+"\r\n"):self.assertEqual(tidy_key(raw),k)
        self.assertEqual(tidy_key(b.replace("+","%2B").replace("=","%3D")+"\n"+b),b)
    def test_region(self):self.assertEqual(region("경상북도 구미시 옥계북로 51"),("경북","구미시"))
    def test_invalid_url(self):self.assertEqual(safeurl("javascript:alert(1)","https://www.data.go.kr"),"https://www.data.go.kr")
    def test_event(self):
        r={"eventNm":"어린이 체험","rdnmadr":"경상북도 구미시","eventStartDate":str(TODAY),"eventEndDate":str(TODAY+timedelta(days=2))}
        self.assertEqual(norm_event(r)[2],"구미시")
        r["eventEndDate"]=str(TODAY-timedelta(days=1))
        self.assertIsNone(norm_event(r))
    def test_benefit(self):
        r={"서비스명":"출산지원금","소관기관명":"경상북도 구미시","지원대상":"조건 확인"}
        self.assertEqual(norm_benefit(r)[4],"출산·육아 지원")
    def test_merged_region(self):
        self.assertEqual(region("전남광주통합특별시 화순군 화순읍"),("전남","화순군"));self.assertEqual(region("전남광주통합특별시 동구 금남로"),("광주","동구"))
    def test_noise(self):
        self.assertIsNone(norm_benefit({"서비스명":"한우 혈통개량 지원","소관기관명":"강원특별자치도 철원군","서비스목적요약":"다산 출산"}))
        self.assertIsNone(norm_tour({"title":"속초등대전망대","addr1":"강원특별자치도 속초시"}));self.assertIsNone(norm_tour({"title":"모주체험 여","addr1":"전북특별자치도 전주시"}))
    def test_tour(self):
        self.assertEqual(norm_tour({"title":"어린이과학관","addr1":"서울특별시 종로구"})[4],"가족 나들이")
if __name__=="__main__":unittest.main()
