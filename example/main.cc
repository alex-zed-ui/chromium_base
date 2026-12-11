#include <cstdio>

#include "base/files/file_path.h"
#include "base/json/json_reader.h"
#include "base/strings/string_number_conversions.h"
#include "base/values.h"

int main() {
  auto config = base::JSONReader::ReadDict(R"({"count":42})",
                                           base::JSON_PARSE_RFC);
  if (!config || config->FindInt("count") != 42) {
    return 1;
  }

  const base::FilePath path = base::FilePath(L"logs").Append(L"base.txt");
  if (path.BaseName().value() != L"base.txt") {
    return 2;
  }

  const auto count = base::NumberToString(*config->FindInt("count"));
  std::printf("Chromium base: count=%s\n", count.c_str());
  return count == "42" ? 0 : 3;
}
