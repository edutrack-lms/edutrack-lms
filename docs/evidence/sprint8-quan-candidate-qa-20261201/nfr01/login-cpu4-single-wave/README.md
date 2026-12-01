# Login capacity4CPU — diagnostic, không campaign acceptance

Cùng application94b3f412, Node22/Linux, dataset/protocol single-wave500login/30sdeadline/bcrypt12 của probe2CPU. Fixture/schema mới; generator2CPU/768MiB, DB2CPU/1536MiB; **chỉ SUT tăng lên4CPU/768MiB**, không đổi pool/threadpool hoặc code. Topology ghi quota4.000.000.000NanoCpus thực tế.

[Report](report.json): **478HTTP200,22timeout30s**, concurrency500 hợp lệ,0/500request dưới500ms, P95 quan sát**29.771,67ms**, result**FAIL**. So với2CPU236HTTP200/264timeout, throughput cải thiện nhưng chưa đạt tiêu chíP95<500ms/zero unexpectederrors. Giữ mọi timeout và dữ liệu16bảng/quyền không đổi. Đã chờ drain trước after-state/dừng SUT.

Chỉ là một wave chẩn đoán capacity; không có warmup/20measuredwaves/3replicas, không cộng vào4campaignreports, không thay #46. Mã script probe giống lượt2CPU, có hash trong report. Việc tăngCPU không đồng nghĩa đủcapacity hoặc code đã được tối ưu; cần Tú peer/profiling. User đã chốt giữ nguyên NFR-01 vàbcrypt12, nên gate#49 tiếp tục chưa đạt.

Fixture mới tạo password/salt/hash private mới theo loader chuẩn, cùng cost12 và độ dài password như lượt2CPU. Vì vậy so sánh giữ logical dataset/seed/counts, không tuyên bố hashes/cột thực của hai DB byte-identical. Before/after kiểm dữ liệu không đổi trong từng lượt; đây là chẩn đoán capacity cần peer, không là campaign đã nhận.
