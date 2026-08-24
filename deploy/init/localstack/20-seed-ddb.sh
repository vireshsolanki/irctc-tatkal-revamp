#!/bin/sh
set -eu

TABLE="${TATKAL_DDB_TABLE:-tatkal}"

put_item() {
  awslocal dynamodb put-item --table-name "$TABLE" --item "$1" >/dev/null
}

put_train_profile() {
  train_number="$1"
  train_name="$2"
  profile_json="$3"
  escaped_profile="$(printf '%s' "$profile_json" | tr -d '\n' | sed 's/"/\\"/g')"
  put_item "{
    \"PK\":{\"S\":\"TRAIN#${train_number}\"},
    \"SK\":{\"S\":\"PROFILE\"},
    \"trainName\":{\"S\":\"${train_name}\"},
    \"profile\":{\"S\":\"${escaped_profile}\"},
    \"updatedAt\":{\"S\":\"2026-08-24T00:00:00Z\"}
  }"
}

seed_shard() {
  train_number="$1"
  journey_date="$2"
  class_code="$3"
  berths="$4"

  put_item "{
    \"PK\":{\"S\":\"T#${train_number}#${journey_date}#${class_code}#META\"},
    \"SK\":{\"S\":\"STATE\"},
    \"frozen\":{\"BOOL\":false},
    \"ver\":{\"N\":\"0\"},
    \"updatedAt\":{\"S\":\"2026-08-24T00:00:00Z\"}
  }"

  berth=0
  while [ "$berth" -lt "$berths" ]; do
    berth_id="$(printf '%04d' "$berth")"
    put_item "{
      \"PK\":{\"S\":\"T#${train_number}#${journey_date}#${class_code}#B#${berth_id}\"},
      \"SK\":{\"S\":\"STATE\"},
      \"occ\":{\"N\":\"0\"},
      \"ver\":{\"N\":\"0\"},
      \"updatedAt\":{\"S\":\"2026-08-24T00:00:00Z\"}
    }"
    berth=$((berth + 1))
  done
}

put_train_profile "12001" "Tatkal Demo Express" '{
  "number":"12001",
  "name":"Tatkal Demo Express",
  "stops":[
    {"code":"NDLS","name":"New Delhi","sequence":1},
    {"code":"CNB","name":"Kanpur Central","sequence":2},
    {"code":"ALD","name":"Prayagraj Junction","sequence":3},
    {"code":"MGS","name":"Pt. Deen Dayal Upadhyaya Jn","sequence":4},
    {"code":"PNBE","name":"Patna Junction","sequence":5}
  ],
  "classes":[
    {"code":"SL","coaches":[{"id":"S1","berths":72},{"id":"S2","berths":72}]},
    {"code":"3A","coaches":[{"id":"B1","berths":64},{"id":"B2","berths":64}]}
  ]
}'

put_train_profile "12951" "West Coast Tatkal Special" '{
  "number":"12951",
  "name":"West Coast Tatkal Special",
  "stops":[
    {"code":"MMCT","name":"Mumbai Central","sequence":1},
    {"code":"BRC","name":"Vadodara Junction","sequence":2},
    {"code":"ST","name":"Surat","sequence":3},
    {"code":"BVI","name":"Borivali","sequence":4}
  ],
  "classes":[
    {"code":"CC","coaches":[{"id":"C1","berths":78},{"id":"C2","berths":78}]},
    {"code":"2S","coaches":[{"id":"D1","berths":102}]}
  ]
}'

put_train_profile "22691" "South Link Superfast" '{
  "number":"22691",
  "name":"South Link Superfast",
  "stops":[
    {"code":"SBC","name":"KSR Bengaluru","sequence":1},
    {"code":"KPD","name":"Katpadi Junction","sequence":2},
    {"code":"MAS","name":"Chennai Central","sequence":3},
    {"code":"BZA","name":"Vijayawada Junction","sequence":4},
    {"code":"WL","name":"Warangal","sequence":5},
    {"code":"SC","name":"Secunderabad Junction","sequence":6}
  ],
  "classes":[
    {"code":"SL","coaches":[{"id":"S1","berths":72},{"id":"S2","berths":72},{"id":"S3","berths":72}]},
    {"code":"3A","coaches":[{"id":"B1","berths":64},{"id":"B2","berths":64}]},
    {"code":"2A","coaches":[{"id":"A1","berths":48}]}
  ]
}'

for date in 2026-08-24 2026-08-25 2026-08-26; do
  seed_shard "12001" "$date" "SL" 144
  seed_shard "12001" "$date" "3A" 128
  seed_shard "12951" "$date" "CC" 156
  seed_shard "12951" "$date" "2S" 102
  seed_shard "22691" "$date" "SL" 216
  seed_shard "22691" "$date" "3A" 128
  seed_shard "22691" "$date" "2A" 48
done
