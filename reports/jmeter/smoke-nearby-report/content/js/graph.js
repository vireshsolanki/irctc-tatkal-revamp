/*
   Licensed to the Apache Software Foundation (ASF) under one or more
   contributor license agreements.  See the NOTICE file distributed with
   this work for additional information regarding copyright ownership.
   The ASF licenses this file to You under the Apache License, Version 2.0
   (the "License"); you may not use this file except in compliance with
   the License.  You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
$(document).ready(function() {

    $(".click-title").mouseenter( function(    e){
        e.preventDefault();
        this.style.cursor="pointer";
    });
    $(".click-title").mousedown( function(event){
        event.preventDefault();
    });

    // Ugly code while this script is shared among several pages
    try{
        refreshHitsPerSecond(true);
    } catch(e){}
    try{
        refreshResponseTimeOverTime(true);
    } catch(e){}
    try{
        refreshResponseTimePercentiles();
    } catch(e){}
});


var responseTimePercentilesInfos = {
        data: {"result": {"minY": 696.0, "minX": 0.0, "maxY": 18509.0, "series": [{"data": [[0.0, 696.0], [0.1, 696.0], [0.2, 696.0], [0.3, 696.0], [0.4, 696.0], [0.5, 696.0], [0.6, 696.0], [0.7, 696.0], [0.8, 696.0], [0.9, 696.0], [1.0, 696.0], [1.1, 696.0], [1.2, 696.0], [1.3, 696.0], [1.4, 696.0], [1.5, 696.0], [1.6, 696.0], [1.7, 1039.0], [1.8, 1039.0], [1.9, 1039.0], [2.0, 1039.0], [2.1, 1039.0], [2.2, 1039.0], [2.3, 1039.0], [2.4, 1039.0], [2.5, 1039.0], [2.6, 1039.0], [2.7, 1039.0], [2.8, 1039.0], [2.9, 1039.0], [3.0, 1039.0], [3.1, 1039.0], [3.2, 1039.0], [3.3, 1039.0], [3.4, 2820.0], [3.5, 2820.0], [3.6, 2820.0], [3.7, 2820.0], [3.8, 2820.0], [3.9, 2820.0], [4.0, 2820.0], [4.1, 2820.0], [4.2, 2820.0], [4.3, 2820.0], [4.4, 2820.0], [4.5, 2820.0], [4.6, 2820.0], [4.7, 2820.0], [4.8, 2820.0], [4.9, 2820.0], [5.0, 3071.0], [5.1, 3071.0], [5.2, 3071.0], [5.3, 3071.0], [5.4, 3071.0], [5.5, 3071.0], [5.6, 3071.0], [5.7, 3071.0], [5.8, 3071.0], [5.9, 3071.0], [6.0, 3071.0], [6.1, 3071.0], [6.2, 3071.0], [6.3, 3071.0], [6.4, 3071.0], [6.5, 3071.0], [6.6, 3071.0], [6.7, 3206.0], [6.8, 3206.0], [6.9, 3206.0], [7.0, 3206.0], [7.1, 3206.0], [7.2, 3206.0], [7.3, 3206.0], [7.4, 3206.0], [7.5, 3206.0], [7.6, 3206.0], [7.7, 3206.0], [7.8, 3206.0], [7.9, 3206.0], [8.0, 3206.0], [8.1, 3206.0], [8.2, 3206.0], [8.3, 3206.0], [8.4, 3471.0], [8.5, 3471.0], [8.6, 3471.0], [8.7, 3471.0], [8.8, 3471.0], [8.9, 3471.0], [9.0, 3471.0], [9.1, 3471.0], [9.2, 3471.0], [9.3, 3471.0], [9.4, 3471.0], [9.5, 3471.0], [9.6, 3471.0], [9.7, 3471.0], [9.8, 3471.0], [9.9, 3471.0], [10.0, 3526.0], [10.1, 3526.0], [10.2, 3526.0], [10.3, 3526.0], [10.4, 3526.0], [10.5, 3526.0], [10.6, 3526.0], [10.7, 3526.0], [10.8, 3526.0], [10.9, 3526.0], [11.0, 3526.0], [11.1, 3526.0], [11.2, 3526.0], [11.3, 3526.0], [11.4, 3526.0], [11.5, 3526.0], [11.6, 3526.0], [11.7, 3868.0], [11.8, 3868.0], [11.9, 3868.0], [12.0, 3868.0], [12.1, 3868.0], [12.2, 3868.0], [12.3, 3868.0], [12.4, 3868.0], [12.5, 3868.0], [12.6, 3868.0], [12.7, 3868.0], [12.8, 3868.0], [12.9, 3868.0], [13.0, 3868.0], [13.1, 3868.0], [13.2, 3868.0], [13.3, 3868.0], [13.4, 4275.0], [13.5, 4275.0], [13.6, 4275.0], [13.7, 4275.0], [13.8, 4275.0], [13.9, 4275.0], [14.0, 4275.0], [14.1, 4275.0], [14.2, 4275.0], [14.3, 4275.0], [14.4, 4275.0], [14.5, 4275.0], [14.6, 4275.0], [14.7, 4275.0], [14.8, 4275.0], [14.9, 4275.0], [15.0, 4856.0], [15.1, 4856.0], [15.2, 4856.0], [15.3, 4856.0], [15.4, 4856.0], [15.5, 4856.0], [15.6, 4856.0], [15.7, 4856.0], [15.8, 4856.0], [15.9, 4856.0], [16.0, 4856.0], [16.1, 4856.0], [16.2, 4856.0], [16.3, 4856.0], [16.4, 4856.0], [16.5, 4856.0], [16.6, 4856.0], [16.7, 5176.0], [16.8, 5176.0], [16.9, 5176.0], [17.0, 5176.0], [17.1, 5176.0], [17.2, 5176.0], [17.3, 5176.0], [17.4, 5176.0], [17.5, 5176.0], [17.6, 5176.0], [17.7, 5176.0], [17.8, 5176.0], [17.9, 5176.0], [18.0, 5176.0], [18.1, 5176.0], [18.2, 5176.0], [18.3, 5176.0], [18.4, 5867.0], [18.5, 5867.0], [18.6, 5867.0], [18.7, 5867.0], [18.8, 5867.0], [18.9, 5867.0], [19.0, 5867.0], [19.1, 5867.0], [19.2, 5867.0], [19.3, 5867.0], [19.4, 5867.0], [19.5, 5867.0], [19.6, 5867.0], [19.7, 5867.0], [19.8, 5867.0], [19.9, 5867.0], [20.0, 5956.0], [20.1, 5956.0], [20.2, 5956.0], [20.3, 5956.0], [20.4, 5956.0], [20.5, 5956.0], [20.6, 5956.0], [20.7, 5956.0], [20.8, 5956.0], [20.9, 5956.0], [21.0, 5956.0], [21.1, 5956.0], [21.2, 5956.0], [21.3, 5956.0], [21.4, 5956.0], [21.5, 5956.0], [21.6, 5956.0], [21.7, 6217.0], [21.8, 6217.0], [21.9, 6217.0], [22.0, 6217.0], [22.1, 6217.0], [22.2, 6217.0], [22.3, 6217.0], [22.4, 6217.0], [22.5, 6217.0], [22.6, 6217.0], [22.7, 6217.0], [22.8, 6217.0], [22.9, 6217.0], [23.0, 6217.0], [23.1, 6217.0], [23.2, 6217.0], [23.3, 6217.0], [23.4, 6836.0], [23.5, 6836.0], [23.6, 6836.0], [23.7, 6836.0], [23.8, 6836.0], [23.9, 6836.0], [24.0, 6836.0], [24.1, 6836.0], [24.2, 6836.0], [24.3, 6836.0], [24.4, 6836.0], [24.5, 6836.0], [24.6, 6836.0], [24.7, 6836.0], [24.8, 6836.0], [24.9, 6836.0], [25.0, 6836.0], [25.1, 6948.0], [25.2, 6948.0], [25.3, 6948.0], [25.4, 6948.0], [25.5, 6948.0], [25.6, 6948.0], [25.7, 6948.0], [25.8, 6948.0], [25.9, 6948.0], [26.0, 6948.0], [26.1, 6948.0], [26.2, 6948.0], [26.3, 6948.0], [26.4, 6948.0], [26.5, 6948.0], [26.6, 6948.0], [26.7, 6993.0], [26.8, 6993.0], [26.9, 6993.0], [27.0, 6993.0], [27.1, 6993.0], [27.2, 6993.0], [27.3, 6993.0], [27.4, 6993.0], [27.5, 6993.0], [27.6, 6993.0], [27.7, 6993.0], [27.8, 6993.0], [27.9, 6993.0], [28.0, 6993.0], [28.1, 6993.0], [28.2, 6993.0], [28.3, 6993.0], [28.4, 7187.0], [28.5, 7187.0], [28.6, 7187.0], [28.7, 7187.0], [28.8, 7187.0], [28.9, 7187.0], [29.0, 7187.0], [29.1, 7187.0], [29.2, 7187.0], [29.3, 7187.0], [29.4, 7187.0], [29.5, 7187.0], [29.6, 7187.0], [29.7, 7187.0], [29.8, 7187.0], [29.9, 7187.0], [30.0, 7187.0], [30.1, 7436.0], [30.2, 7436.0], [30.3, 7436.0], [30.4, 7436.0], [30.5, 7436.0], [30.6, 7436.0], [30.7, 7436.0], [30.8, 7436.0], [30.9, 7436.0], [31.0, 7436.0], [31.1, 7436.0], [31.2, 7436.0], [31.3, 7436.0], [31.4, 7436.0], [31.5, 7436.0], [31.6, 7436.0], [31.7, 7609.0], [31.8, 7609.0], [31.9, 7609.0], [32.0, 7609.0], [32.1, 7609.0], [32.2, 7609.0], [32.3, 7609.0], [32.4, 7609.0], [32.5, 7609.0], [32.6, 7609.0], [32.7, 7609.0], [32.8, 7609.0], [32.9, 7609.0], [33.0, 7609.0], [33.1, 7609.0], [33.2, 7609.0], [33.3, 7609.0], [33.4, 7683.0], [33.5, 7683.0], [33.6, 7683.0], [33.7, 7683.0], [33.8, 7683.0], [33.9, 7683.0], [34.0, 7683.0], [34.1, 7683.0], [34.2, 7683.0], [34.3, 7683.0], [34.4, 7683.0], [34.5, 7683.0], [34.6, 7683.0], [34.7, 7683.0], [34.8, 7683.0], [34.9, 7683.0], [35.0, 7683.0], [35.1, 8030.0], [35.2, 8030.0], [35.3, 8030.0], [35.4, 8030.0], [35.5, 8030.0], [35.6, 8030.0], [35.7, 8030.0], [35.8, 8030.0], [35.9, 8030.0], [36.0, 8030.0], [36.1, 8030.0], [36.2, 8030.0], [36.3, 8030.0], [36.4, 8030.0], [36.5, 8030.0], [36.6, 8030.0], [36.7, 8307.0], [36.8, 8307.0], [36.9, 8307.0], [37.0, 8307.0], [37.1, 8307.0], [37.2, 8307.0], [37.3, 8307.0], [37.4, 8307.0], [37.5, 8307.0], [37.6, 8307.0], [37.7, 8307.0], [37.8, 8307.0], [37.9, 8307.0], [38.0, 8307.0], [38.1, 8307.0], [38.2, 8307.0], [38.3, 8307.0], [38.4, 8660.0], [38.5, 8660.0], [38.6, 8660.0], [38.7, 8660.0], [38.8, 8660.0], [38.9, 8660.0], [39.0, 8660.0], [39.1, 8660.0], [39.2, 8660.0], [39.3, 8660.0], [39.4, 8660.0], [39.5, 8660.0], [39.6, 8660.0], [39.7, 8660.0], [39.8, 8660.0], [39.9, 8660.0], [40.0, 8676.0], [40.1, 8676.0], [40.2, 8676.0], [40.3, 8676.0], [40.4, 8676.0], [40.5, 8676.0], [40.6, 8676.0], [40.7, 8676.0], [40.8, 8676.0], [40.9, 8676.0], [41.0, 8676.0], [41.1, 8676.0], [41.2, 8676.0], [41.3, 8676.0], [41.4, 8676.0], [41.5, 8676.0], [41.6, 8676.0], [41.7, 8748.0], [41.8, 8748.0], [41.9, 8748.0], [42.0, 8748.0], [42.1, 8748.0], [42.2, 8748.0], [42.3, 8748.0], [42.4, 8748.0], [42.5, 8748.0], [42.6, 8748.0], [42.7, 8748.0], [42.8, 8748.0], [42.9, 8748.0], [43.0, 8748.0], [43.1, 8748.0], [43.2, 8748.0], [43.3, 8748.0], [43.4, 9281.0], [43.5, 9281.0], [43.6, 9281.0], [43.7, 9281.0], [43.8, 9281.0], [43.9, 9281.0], [44.0, 9281.0], [44.1, 9281.0], [44.2, 9281.0], [44.3, 9281.0], [44.4, 9281.0], [44.5, 9281.0], [44.6, 9281.0], [44.7, 9281.0], [44.8, 9281.0], [44.9, 9281.0], [45.0, 10125.0], [45.1, 10125.0], [45.2, 10125.0], [45.3, 10125.0], [45.4, 10125.0], [45.5, 10125.0], [45.6, 10125.0], [45.7, 10125.0], [45.8, 10125.0], [45.9, 10125.0], [46.0, 10125.0], [46.1, 10125.0], [46.2, 10125.0], [46.3, 10125.0], [46.4, 10125.0], [46.5, 10125.0], [46.6, 10125.0], [46.7, 10182.0], [46.8, 10182.0], [46.9, 10182.0], [47.0, 10182.0], [47.1, 10182.0], [47.2, 10182.0], [47.3, 10182.0], [47.4, 10182.0], [47.5, 10182.0], [47.6, 10182.0], [47.7, 10182.0], [47.8, 10182.0], [47.9, 10182.0], [48.0, 10182.0], [48.1, 10182.0], [48.2, 10182.0], [48.3, 10182.0], [48.4, 10614.0], [48.5, 10614.0], [48.6, 10614.0], [48.7, 10614.0], [48.8, 10614.0], [48.9, 10614.0], [49.0, 10614.0], [49.1, 10614.0], [49.2, 10614.0], [49.3, 10614.0], [49.4, 10614.0], [49.5, 10614.0], [49.6, 10614.0], [49.7, 10614.0], [49.8, 10614.0], [49.9, 10614.0], [50.0, 11209.0], [50.1, 11209.0], [50.2, 11209.0], [50.3, 11209.0], [50.4, 11209.0], [50.5, 11209.0], [50.6, 11209.0], [50.7, 11209.0], [50.8, 11209.0], [50.9, 11209.0], [51.0, 11209.0], [51.1, 11209.0], [51.2, 11209.0], [51.3, 11209.0], [51.4, 11209.0], [51.5, 11209.0], [51.6, 11209.0], [51.7, 11453.0], [51.8, 11453.0], [51.9, 11453.0], [52.0, 11453.0], [52.1, 11453.0], [52.2, 11453.0], [52.3, 11453.0], [52.4, 11453.0], [52.5, 11453.0], [52.6, 11453.0], [52.7, 11453.0], [52.8, 11453.0], [52.9, 11453.0], [53.0, 11453.0], [53.1, 11453.0], [53.2, 11453.0], [53.3, 11453.0], [53.4, 11504.0], [53.5, 11504.0], [53.6, 11504.0], [53.7, 11504.0], [53.8, 11504.0], [53.9, 11504.0], [54.0, 11504.0], [54.1, 11504.0], [54.2, 11504.0], [54.3, 11504.0], [54.4, 11504.0], [54.5, 11504.0], [54.6, 11504.0], [54.7, 11504.0], [54.8, 11504.0], [54.9, 11504.0], [55.0, 11589.0], [55.1, 11589.0], [55.2, 11589.0], [55.3, 11589.0], [55.4, 11589.0], [55.5, 11589.0], [55.6, 11589.0], [55.7, 11589.0], [55.8, 11589.0], [55.9, 11589.0], [56.0, 11589.0], [56.1, 11589.0], [56.2, 11589.0], [56.3, 11589.0], [56.4, 11589.0], [56.5, 11589.0], [56.6, 11589.0], [56.7, 11789.0], [56.8, 11789.0], [56.9, 11789.0], [57.0, 11789.0], [57.1, 11789.0], [57.2, 11789.0], [57.3, 11789.0], [57.4, 11789.0], [57.5, 11789.0], [57.6, 11789.0], [57.7, 11789.0], [57.8, 11789.0], [57.9, 11789.0], [58.0, 11789.0], [58.1, 11789.0], [58.2, 11789.0], [58.3, 11789.0], [58.4, 12000.0], [58.5, 12000.0], [58.6, 12000.0], [58.7, 12000.0], [58.8, 12000.0], [58.9, 12000.0], [59.0, 12000.0], [59.1, 12000.0], [59.2, 12000.0], [59.3, 12000.0], [59.4, 12000.0], [59.5, 12000.0], [59.6, 12000.0], [59.7, 12000.0], [59.8, 12000.0], [59.9, 12000.0], [60.0, 12017.0], [60.1, 12017.0], [60.2, 12017.0], [60.3, 12017.0], [60.4, 12017.0], [60.5, 12017.0], [60.6, 12017.0], [60.7, 12017.0], [60.8, 12017.0], [60.9, 12017.0], [61.0, 12017.0], [61.1, 12017.0], [61.2, 12017.0], [61.3, 12017.0], [61.4, 12017.0], [61.5, 12017.0], [61.6, 12017.0], [61.7, 12102.0], [61.8, 12102.0], [61.9, 12102.0], [62.0, 12102.0], [62.1, 12102.0], [62.2, 12102.0], [62.3, 12102.0], [62.4, 12102.0], [62.5, 12102.0], [62.6, 12102.0], [62.7, 12102.0], [62.8, 12102.0], [62.9, 12102.0], [63.0, 12102.0], [63.1, 12102.0], [63.2, 12102.0], [63.3, 12102.0], [63.4, 12433.0], [63.5, 12433.0], [63.6, 12433.0], [63.7, 12433.0], [63.8, 12433.0], [63.9, 12433.0], [64.0, 12433.0], [64.1, 12433.0], [64.2, 12433.0], [64.3, 12433.0], [64.4, 12433.0], [64.5, 12433.0], [64.6, 12433.0], [64.7, 12433.0], [64.8, 12433.0], [64.9, 12433.0], [65.0, 12435.0], [65.1, 12435.0], [65.2, 12435.0], [65.3, 12435.0], [65.4, 12435.0], [65.5, 12435.0], [65.6, 12435.0], [65.7, 12435.0], [65.8, 12435.0], [65.9, 12435.0], [66.0, 12435.0], [66.1, 12435.0], [66.2, 12435.0], [66.3, 12435.0], [66.4, 12435.0], [66.5, 12435.0], [66.6, 12435.0], [66.7, 12494.0], [66.8, 12494.0], [66.9, 12494.0], [67.0, 12494.0], [67.1, 12494.0], [67.2, 12494.0], [67.3, 12494.0], [67.4, 12494.0], [67.5, 12494.0], [67.6, 12494.0], [67.7, 12494.0], [67.8, 12494.0], [67.9, 12494.0], [68.0, 12494.0], [68.1, 12494.0], [68.2, 12494.0], [68.3, 12494.0], [68.4, 13108.0], [68.5, 13108.0], [68.6, 13108.0], [68.7, 13108.0], [68.8, 13108.0], [68.9, 13108.0], [69.0, 13108.0], [69.1, 13108.0], [69.2, 13108.0], [69.3, 13108.0], [69.4, 13108.0], [69.5, 13108.0], [69.6, 13108.0], [69.7, 13108.0], [69.8, 13108.0], [69.9, 13108.0], [70.0, 13357.0], [70.1, 13357.0], [70.2, 13357.0], [70.3, 13357.0], [70.4, 13357.0], [70.5, 13357.0], [70.6, 13357.0], [70.7, 13357.0], [70.8, 13357.0], [70.9, 13357.0], [71.0, 13357.0], [71.1, 13357.0], [71.2, 13357.0], [71.3, 13357.0], [71.4, 13357.0], [71.5, 13357.0], [71.6, 13357.0], [71.7, 13500.0], [71.8, 13500.0], [71.9, 13500.0], [72.0, 13500.0], [72.1, 13500.0], [72.2, 13500.0], [72.3, 13500.0], [72.4, 13500.0], [72.5, 13500.0], [72.6, 13500.0], [72.7, 13500.0], [72.8, 13500.0], [72.9, 13500.0], [73.0, 13500.0], [73.1, 13500.0], [73.2, 13500.0], [73.3, 13500.0], [73.4, 13658.0], [73.5, 13658.0], [73.6, 13658.0], [73.7, 13658.0], [73.8, 13658.0], [73.9, 13658.0], [74.0, 13658.0], [74.1, 13658.0], [74.2, 13658.0], [74.3, 13658.0], [74.4, 13658.0], [74.5, 13658.0], [74.6, 13658.0], [74.7, 13658.0], [74.8, 13658.0], [74.9, 13658.0], [75.0, 14052.0], [75.1, 14052.0], [75.2, 14052.0], [75.3, 14052.0], [75.4, 14052.0], [75.5, 14052.0], [75.6, 14052.0], [75.7, 14052.0], [75.8, 14052.0], [75.9, 14052.0], [76.0, 14052.0], [76.1, 14052.0], [76.2, 14052.0], [76.3, 14052.0], [76.4, 14052.0], [76.5, 14052.0], [76.6, 14052.0], [76.7, 14211.0], [76.8, 14211.0], [76.9, 14211.0], [77.0, 14211.0], [77.1, 14211.0], [77.2, 14211.0], [77.3, 14211.0], [77.4, 14211.0], [77.5, 14211.0], [77.6, 14211.0], [77.7, 14211.0], [77.8, 14211.0], [77.9, 14211.0], [78.0, 14211.0], [78.1, 14211.0], [78.2, 14211.0], [78.3, 14211.0], [78.4, 14712.0], [78.5, 14712.0], [78.6, 14712.0], [78.7, 14712.0], [78.8, 14712.0], [78.9, 14712.0], [79.0, 14712.0], [79.1, 14712.0], [79.2, 14712.0], [79.3, 14712.0], [79.4, 14712.0], [79.5, 14712.0], [79.6, 14712.0], [79.7, 14712.0], [79.8, 14712.0], [79.9, 14712.0], [80.0, 14712.0], [80.1, 14749.0], [80.2, 14749.0], [80.3, 14749.0], [80.4, 14749.0], [80.5, 14749.0], [80.6, 14749.0], [80.7, 14749.0], [80.8, 14749.0], [80.9, 14749.0], [81.0, 14749.0], [81.1, 14749.0], [81.2, 14749.0], [81.3, 14749.0], [81.4, 14749.0], [81.5, 14749.0], [81.6, 14749.0], [81.7, 14847.0], [81.8, 14847.0], [81.9, 14847.0], [82.0, 14847.0], [82.1, 14847.0], [82.2, 14847.0], [82.3, 14847.0], [82.4, 14847.0], [82.5, 14847.0], [82.6, 14847.0], [82.7, 14847.0], [82.8, 14847.0], [82.9, 14847.0], [83.0, 14847.0], [83.1, 14847.0], [83.2, 14847.0], [83.3, 14847.0], [83.4, 15331.0], [83.5, 15331.0], [83.6, 15331.0], [83.7, 15331.0], [83.8, 15331.0], [83.9, 15331.0], [84.0, 15331.0], [84.1, 15331.0], [84.2, 15331.0], [84.3, 15331.0], [84.4, 15331.0], [84.5, 15331.0], [84.6, 15331.0], [84.7, 15331.0], [84.8, 15331.0], [84.9, 15331.0], [85.0, 15331.0], [85.1, 16007.0], [85.2, 16007.0], [85.3, 16007.0], [85.4, 16007.0], [85.5, 16007.0], [85.6, 16007.0], [85.7, 16007.0], [85.8, 16007.0], [85.9, 16007.0], [86.0, 16007.0], [86.1, 16007.0], [86.2, 16007.0], [86.3, 16007.0], [86.4, 16007.0], [86.5, 16007.0], [86.6, 16007.0], [86.7, 16800.0], [86.8, 16800.0], [86.9, 16800.0], [87.0, 16800.0], [87.1, 16800.0], [87.2, 16800.0], [87.3, 16800.0], [87.4, 16800.0], [87.5, 16800.0], [87.6, 16800.0], [87.7, 16800.0], [87.8, 16800.0], [87.9, 16800.0], [88.0, 16800.0], [88.1, 16800.0], [88.2, 16800.0], [88.3, 16800.0], [88.4, 17025.0], [88.5, 17025.0], [88.6, 17025.0], [88.7, 17025.0], [88.8, 17025.0], [88.9, 17025.0], [89.0, 17025.0], [89.1, 17025.0], [89.2, 17025.0], [89.3, 17025.0], [89.4, 17025.0], [89.5, 17025.0], [89.6, 17025.0], [89.7, 17025.0], [89.8, 17025.0], [89.9, 17025.0], [90.0, 17025.0], [90.1, 17325.0], [90.2, 17325.0], [90.3, 17325.0], [90.4, 17325.0], [90.5, 17325.0], [90.6, 17325.0], [90.7, 17325.0], [90.8, 17325.0], [90.9, 17325.0], [91.0, 17325.0], [91.1, 17325.0], [91.2, 17325.0], [91.3, 17325.0], [91.4, 17325.0], [91.5, 17325.0], [91.6, 17325.0], [91.7, 17534.0], [91.8, 17534.0], [91.9, 17534.0], [92.0, 17534.0], [92.1, 17534.0], [92.2, 17534.0], [92.3, 17534.0], [92.4, 17534.0], [92.5, 17534.0], [92.6, 17534.0], [92.7, 17534.0], [92.8, 17534.0], [92.9, 17534.0], [93.0, 17534.0], [93.1, 17534.0], [93.2, 17534.0], [93.3, 17534.0], [93.4, 17735.0], [93.5, 17735.0], [93.6, 17735.0], [93.7, 17735.0], [93.8, 17735.0], [93.9, 17735.0], [94.0, 17735.0], [94.1, 17735.0], [94.2, 17735.0], [94.3, 17735.0], [94.4, 17735.0], [94.5, 17735.0], [94.6, 17735.0], [94.7, 17735.0], [94.8, 17735.0], [94.9, 17735.0], [95.0, 17735.0], [95.1, 17924.0], [95.2, 17924.0], [95.3, 17924.0], [95.4, 17924.0], [95.5, 17924.0], [95.6, 17924.0], [95.7, 17924.0], [95.8, 17924.0], [95.9, 17924.0], [96.0, 17924.0], [96.1, 17924.0], [96.2, 17924.0], [96.3, 17924.0], [96.4, 17924.0], [96.5, 17924.0], [96.6, 17924.0], [96.7, 18123.0], [96.8, 18123.0], [96.9, 18123.0], [97.0, 18123.0], [97.1, 18123.0], [97.2, 18123.0], [97.3, 18123.0], [97.4, 18123.0], [97.5, 18123.0], [97.6, 18123.0], [97.7, 18123.0], [97.8, 18123.0], [97.9, 18123.0], [98.0, 18123.0], [98.1, 18123.0], [98.2, 18123.0], [98.3, 18123.0], [98.4, 18509.0], [98.5, 18509.0], [98.6, 18509.0], [98.7, 18509.0], [98.8, 18509.0], [98.9, 18509.0], [99.0, 18509.0], [99.1, 18509.0], [99.2, 18509.0], [99.3, 18509.0], [99.4, 18509.0], [99.5, 18509.0], [99.6, 18509.0], [99.7, 18509.0], [99.8, 18509.0], [99.9, 18509.0], [100.0, 18509.0]], "isOverall": false, "label": "POST /bookings", "isController": false}], "supportsControllersDiscrimination": true, "maxX": 100.0, "title": "Response Time Percentiles"}},
        getOptions: function() {
            return {
                series: {
                    points: { show: false }
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendResponseTimePercentiles'
                },
                xaxis: {
                    tickDecimals: 1,
                    axisLabel: "Percentiles",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Percentile value in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : %x.2 percentile was %y ms"
                },
                selection: { mode: "xy" },
            };
        },
        createGraph: function() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesResponseTimePercentiles"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotResponseTimesPercentiles"), dataset, options);
            // setup overview
            $.plot($("#overviewResponseTimesPercentiles"), dataset, prepareOverviewOptions(options));
        }
};

/**
 * @param elementId Id of element where we display message
 */
function setEmptyGraph(elementId) {
    $(function() {
        $(elementId).text("No graph series with filter="+seriesFilter);
    });
}

// Response times percentiles
function refreshResponseTimePercentiles() {
    var infos = responseTimePercentilesInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyResponseTimePercentiles");
        return;
    }
    if (isGraph($("#flotResponseTimesPercentiles"))){
        infos.createGraph();
    } else {
        var choiceContainer = $("#choicesResponseTimePercentiles");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotResponseTimesPercentiles", "#overviewResponseTimesPercentiles");
        $('#bodyResponseTimePercentiles .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
}

var responseTimeDistributionInfos = {
        data: {"result": {"minY": 1.0, "minX": 600.0, "maxY": 3.0, "series": [{"data": [[600.0, 1.0], [1000.0, 1.0], [2800.0, 1.0], [3000.0, 1.0], [3200.0, 1.0], [3400.0, 1.0], [3500.0, 1.0], [3800.0, 1.0], [4200.0, 1.0], [4800.0, 1.0], [5100.0, 1.0], [5800.0, 1.0], [5900.0, 1.0], [6200.0, 1.0], [6800.0, 1.0], [6900.0, 2.0], [7100.0, 1.0], [7400.0, 1.0], [7600.0, 2.0], [8000.0, 1.0], [8300.0, 1.0], [8600.0, 2.0], [8700.0, 1.0], [9200.0, 1.0], [10100.0, 2.0], [10600.0, 1.0], [11200.0, 1.0], [11400.0, 1.0], [11500.0, 2.0], [11700.0, 1.0], [12100.0, 1.0], [12000.0, 2.0], [12400.0, 3.0], [13100.0, 1.0], [13300.0, 1.0], [13500.0, 1.0], [13600.0, 1.0], [14000.0, 1.0], [14200.0, 1.0], [14700.0, 2.0], [14800.0, 1.0], [15300.0, 1.0], [16000.0, 1.0], [16800.0, 1.0], [17300.0, 1.0], [17000.0, 1.0], [17500.0, 1.0], [17900.0, 1.0], [17700.0, 1.0], [18100.0, 1.0], [18500.0, 1.0]], "isOverall": false, "label": "POST /bookings", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 100, "maxX": 18500.0, "title": "Response Time Distribution"}},
        getOptions: function() {
            var granularity = this.data.result.granularity;
            return {
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendResponseTimeDistribution'
                },
                xaxis:{
                    axisLabel: "Response times in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of responses",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                bars : {
                    show: true,
                    barWidth: this.data.result.granularity
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: function(label, xval, yval, flotItem){
                        return yval + " responses for " + label + " were between " + xval + " and " + (xval + granularity) + " ms";
                    }
                }
            };
        },
        createGraph: function() {
            var data = this.data;
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotResponseTimeDistribution"), prepareData(data.result.series, $("#choicesResponseTimeDistribution")), options);
        }

};

// Response time distribution
function refreshResponseTimeDistribution() {
    var infos = responseTimeDistributionInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyResponseTimeDistribution");
        return;
    }
    if (isGraph($("#flotResponseTimeDistribution"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesResponseTimeDistribution");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        $('#footerResponseTimeDistribution .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};


var syntheticResponseTimeDistributionInfos = {
        data: {"result": {"minY": 2.0, "minX": 1.0, "ticks": [[0, "Requests having \nresponse time <= 500ms"], [1, "Requests having \nresponse time > 500ms and <= 1,500ms"], [2, "Requests having \nresponse time > 1,500ms"], [3, "Requests in error"]], "maxY": 58.0, "series": [{"data": [], "color": "#9ACD32", "isOverall": false, "label": "Requests having \nresponse time <= 500ms", "isController": false}, {"data": [[1.0, 2.0]], "color": "yellow", "isOverall": false, "label": "Requests having \nresponse time > 500ms and <= 1,500ms", "isController": false}, {"data": [[2.0, 58.0]], "color": "orange", "isOverall": false, "label": "Requests having \nresponse time > 1,500ms", "isController": false}, {"data": [], "color": "#FF6347", "isOverall": false, "label": "Requests in error", "isController": false}], "supportsControllersDiscrimination": false, "maxX": 2.0, "title": "Synthetic Response Times Distribution"}},
        getOptions: function() {
            return {
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendSyntheticResponseTimeDistribution'
                },
                xaxis:{
                    axisLabel: "Response times ranges",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                    tickLength:0,
                    min:-0.5,
                    max:3.5
                },
                yaxis: {
                    axisLabel: "Number of responses",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                bars : {
                    show: true,
                    align: "center",
                    barWidth: 0.25,
                    fill:.75
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: function(label, xval, yval, flotItem){
                        return yval + " " + label;
                    }
                }
            };
        },
        createGraph: function() {
            var data = this.data;
            var options = this.getOptions();
            prepareOptions(options, data);
            options.xaxis.ticks = data.result.ticks;
            $.plot($("#flotSyntheticResponseTimeDistribution"), prepareData(data.result.series, $("#choicesSyntheticResponseTimeDistribution")), options);
        }

};

// Response time distribution
function refreshSyntheticResponseTimeDistribution() {
    var infos = syntheticResponseTimeDistributionInfos;
    prepareSeries(infos.data, true);
    if (isGraph($("#flotSyntheticResponseTimeDistribution"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesSyntheticResponseTimeDistribution");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        $('#footerSyntheticResponseTimeDistribution .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var activeThreadsOverTimeInfos = {
        data: {"result": {"minY": 28.033333333333342, "minX": 1.787901E12, "maxY": 28.033333333333342, "series": [{"data": [[1.787901E12, 28.033333333333342]], "isOverall": false, "label": "Live Booking Load", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 60000, "maxX": 1.787901E12, "title": "Active Threads Over Time"}},
        getOptions: function() {
            return {
                series: {
                    stack: true,
                    lines: {
                        show: true,
                        fill: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of active threads",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                legend: {
                    noColumns: 6,
                    show: true,
                    container: '#legendActiveThreadsOverTime'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                selection: {
                    mode: 'xy'
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : At %x there were %y active threads"
                }
            };
        },
        createGraph: function() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesActiveThreadsOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotActiveThreadsOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewActiveThreadsOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Active Threads Over Time
function refreshActiveThreadsOverTime(fixTimestamps) {
    var infos = activeThreadsOverTimeInfos;
    prepareSeries(infos.data);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotActiveThreadsOverTime"))) {
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesActiveThreadsOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotActiveThreadsOverTime", "#overviewActiveThreadsOverTime");
        $('#footerActiveThreadsOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var timeVsThreadsInfos = {
        data: {"result": {"minY": 4275.0, "minX": 1.0, "maxY": 18509.0, "series": [{"data": [[2.0, 18123.0], [3.0, 17735.0], [4.0, 17924.0], [5.0, 17534.0], [6.0, 17025.0], [7.0, 17325.0], [8.0, 16800.0], [9.0, 16007.0], [10.0, 15331.0], [11.0, 14847.0], [12.0, 14712.0], [13.0, 14749.0], [14.0, 14211.0], [15.0, 13658.0], [16.0, 7098.0], [17.0, 14052.0], [18.0, 13357.0], [19.0, 13108.0], [20.0, 6766.5], [21.0, 12433.0], [22.0, 12435.0], [23.0, 12017.0], [24.0, 12000.0], [25.0, 11789.0], [26.0, 11589.0], [27.0, 11504.0], [28.0, 12102.0], [29.0, 11453.0], [30.0, 11209.0], [31.0, 10614.0], [33.0, 10182.0], [32.0, 10125.0], [35.0, 8660.0], [34.0, 9281.0], [37.0, 8676.0], [36.0, 8748.0], [39.0, 7436.0], [38.0, 8307.0], [40.0, 5425.0], [41.0, 7609.0], [42.0, 4653.333333333333], [43.0, 7187.0], [45.0, 5232.0], [44.0, 6948.0], [47.0, 5956.0], [46.0, 6836.0], [49.0, 4867.5], [48.0, 6217.0], [50.0, 4351.0], [51.0, 4856.0], [52.0, 4275.0], [1.0, 18509.0]], "isOverall": false, "label": "POST /bookings", "isController": false}, {"data": [[28.033333333333342, 10281.516666666666]], "isOverall": false, "label": "POST /bookings-Aggregated", "isController": false}], "supportsControllersDiscrimination": true, "maxX": 52.0, "title": "Time VS Threads"}},
        getOptions: function() {
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    axisLabel: "Number of active threads",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Average response times in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                legend: { noColumns: 2,show: true, container: '#legendTimeVsThreads' },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s: At %x.2 active threads, Average response time was %y.2 ms"
                }
            };
        },
        createGraph: function() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesTimeVsThreads"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotTimesVsThreads"), dataset, options);
            // setup overview
            $.plot($("#overviewTimesVsThreads"), dataset, prepareOverviewOptions(options));
        }
};

// Time vs threads
function refreshTimeVsThreads(){
    var infos = timeVsThreadsInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyTimeVsThreads");
        return;
    }
    if(isGraph($("#flotTimesVsThreads"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesTimeVsThreads");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotTimesVsThreads", "#overviewTimesVsThreads");
        $('#footerTimeVsThreads .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var bytesThroughputOverTimeInfos = {
        data : {"result": {"minY": 390.45, "minX": 1.787901E12, "maxY": 1316.7833333333333, "series": [{"data": [[1.787901E12, 390.45]], "isOverall": false, "label": "Bytes received per second", "isController": false}, {"data": [[1.787901E12, 1316.7833333333333]], "isOverall": false, "label": "Bytes sent per second", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 60000, "maxX": 1.787901E12, "title": "Bytes Throughput Over Time"}},
        getOptions : function(){
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity) ,
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Bytes / sec",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendBytesThroughputOverTime'
                },
                selection: {
                    mode: "xy"
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s at %x was %y"
                }
            };
        },
        createGraph : function() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesBytesThroughputOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotBytesThroughputOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewBytesThroughputOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Bytes throughput Over Time
function refreshBytesThroughputOverTime(fixTimestamps) {
    var infos = bytesThroughputOverTimeInfos;
    prepareSeries(infos.data);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotBytesThroughputOverTime"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesBytesThroughputOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotBytesThroughputOverTime", "#overviewBytesThroughputOverTime");
        $('#footerBytesThroughputOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
}

var responseTimesOverTimeInfos = {
        data: {"result": {"minY": 10281.516666666666, "minX": 1.787901E12, "maxY": 10281.516666666666, "series": [{"data": [[1.787901E12, 10281.516666666666]], "isOverall": false, "label": "POST /bookings", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 60000, "maxX": 1.787901E12, "title": "Response Time Over Time"}},
        getOptions: function(){
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Average response time in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendResponseTimesOverTime'
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : at %x Average response time was %y ms"
                }
            };
        },
        createGraph: function() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesResponseTimesOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotResponseTimesOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewResponseTimesOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Response Times Over Time
function refreshResponseTimeOverTime(fixTimestamps) {
    var infos = responseTimesOverTimeInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyResponseTimeOverTime");
        return;
    }
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotResponseTimesOverTime"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesResponseTimesOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotResponseTimesOverTime", "#overviewResponseTimesOverTime");
        $('#footerResponseTimesOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var latenciesOverTimeInfos = {
        data: {"result": {"minY": 10281.450000000006, "minX": 1.787901E12, "maxY": 10281.450000000006, "series": [{"data": [[1.787901E12, 10281.450000000006]], "isOverall": false, "label": "POST /bookings", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 60000, "maxX": 1.787901E12, "title": "Latencies Over Time"}},
        getOptions: function() {
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Average response latencies in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendLatenciesOverTime'
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : at %x Average latency was %y ms"
                }
            };
        },
        createGraph: function () {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesLatenciesOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotLatenciesOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewLatenciesOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Latencies Over Time
function refreshLatenciesOverTime(fixTimestamps) {
    var infos = latenciesOverTimeInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyLatenciesOverTime");
        return;
    }
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotLatenciesOverTime"))) {
        infos.createGraph();
    }else {
        var choiceContainer = $("#choicesLatenciesOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotLatenciesOverTime", "#overviewLatenciesOverTime");
        $('#footerLatenciesOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var connectTimeOverTimeInfos = {
        data: {"result": {"minY": 10.733333333333327, "minX": 1.787901E12, "maxY": 10.733333333333327, "series": [{"data": [[1.787901E12, 10.733333333333327]], "isOverall": false, "label": "POST /bookings", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 60000, "maxX": 1.787901E12, "title": "Connect Time Over Time"}},
        getOptions: function() {
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getConnectTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Average Connect Time in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendConnectTimeOverTime'
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : at %x Average connect time was %y ms"
                }
            };
        },
        createGraph: function () {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesConnectTimeOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotConnectTimeOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewConnectTimeOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Connect Time Over Time
function refreshConnectTimeOverTime(fixTimestamps) {
    var infos = connectTimeOverTimeInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyConnectTimeOverTime");
        return;
    }
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotConnectTimeOverTime"))) {
        infos.createGraph();
    }else {
        var choiceContainer = $("#choicesConnectTimeOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotConnectTimeOverTime", "#overviewConnectTimeOverTime");
        $('#footerConnectTimeOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var responseTimePercentilesOverTimeInfos = {
        data: {"result": {"minY": 696.0, "minX": 1.787901E12, "maxY": 18509.0, "series": [{"data": [[1.787901E12, 18509.0]], "isOverall": false, "label": "Max", "isController": false}, {"data": [[1.787901E12, 17295.0]], "isOverall": false, "label": "90th percentile", "isController": false}, {"data": [[1.787901E12, 18509.0]], "isOverall": false, "label": "99th percentile", "isController": false}, {"data": [[1.787901E12, 17914.55]], "isOverall": false, "label": "95th percentile", "isController": false}, {"data": [[1.787901E12, 696.0]], "isOverall": false, "label": "Min", "isController": false}, {"data": [[1.787901E12, 10911.5]], "isOverall": false, "label": "Median", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 60000, "maxX": 1.787901E12, "title": "Response Time Percentiles Over Time (successful requests only)"}},
        getOptions: function() {
            return {
                series: {
                    lines: {
                        show: true,
                        fill: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Response Time in ms",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: '#legendResponseTimePercentilesOverTime'
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s : at %x Response time was %y ms"
                }
            };
        },
        createGraph: function () {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesResponseTimePercentilesOverTime"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotResponseTimePercentilesOverTime"), dataset, options);
            // setup overview
            $.plot($("#overviewResponseTimePercentilesOverTime"), dataset, prepareOverviewOptions(options));
        }
};

// Response Time Percentiles Over Time
function refreshResponseTimePercentilesOverTime(fixTimestamps) {
    var infos = responseTimePercentilesOverTimeInfos;
    prepareSeries(infos.data);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotResponseTimePercentilesOverTime"))) {
        infos.createGraph();
    }else {
        var choiceContainer = $("#choicesResponseTimePercentilesOverTime");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotResponseTimePercentilesOverTime", "#overviewResponseTimePercentilesOverTime");
        $('#footerResponseTimePercentilesOverTime .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};


var responseTimeVsRequestInfos = {
    data: {"result": {"minY": 6914.5, "minX": 1.0, "maxY": 12435.0, "series": [{"data": [[2.0, 6914.5], [4.0, 9758.0], [1.0, 9281.0], [3.0, 12435.0]], "isOverall": false, "label": "Successes", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 1000, "maxX": 4.0, "title": "Response Time Vs Request"}},
    getOptions: function() {
        return {
            series: {
                lines: {
                    show: false
                },
                points: {
                    show: true
                }
            },
            xaxis: {
                axisLabel: "Global number of requests per second",
                axisLabelUseCanvas: true,
                axisLabelFontSizePixels: 12,
                axisLabelFontFamily: 'Verdana, Arial',
                axisLabelPadding: 20,
            },
            yaxis: {
                axisLabel: "Median Response Time in ms",
                axisLabelUseCanvas: true,
                axisLabelFontSizePixels: 12,
                axisLabelFontFamily: 'Verdana, Arial',
                axisLabelPadding: 20,
            },
            legend: {
                noColumns: 2,
                show: true,
                container: '#legendResponseTimeVsRequest'
            },
            selection: {
                mode: 'xy'
            },
            grid: {
                hoverable: true // IMPORTANT! this is needed for tooltip to work
            },
            tooltip: true,
            tooltipOpts: {
                content: "%s : Median response time at %x req/s was %y ms"
            },
            colors: ["#9ACD32", "#FF6347"]
        };
    },
    createGraph: function () {
        var data = this.data;
        var dataset = prepareData(data.result.series, $("#choicesResponseTimeVsRequest"));
        var options = this.getOptions();
        prepareOptions(options, data);
        $.plot($("#flotResponseTimeVsRequest"), dataset, options);
        // setup overview
        $.plot($("#overviewResponseTimeVsRequest"), dataset, prepareOverviewOptions(options));

    }
};

// Response Time vs Request
function refreshResponseTimeVsRequest() {
    var infos = responseTimeVsRequestInfos;
    prepareSeries(infos.data);
    if (isGraph($("#flotResponseTimeVsRequest"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesResponseTimeVsRequest");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotResponseTimeVsRequest", "#overviewResponseTimeVsRequest");
        $('#footerResponseRimeVsRequest .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};


var latenciesVsRequestInfos = {
    data: {"result": {"minY": 6914.5, "minX": 1.0, "maxY": 12435.0, "series": [{"data": [[2.0, 6914.5], [4.0, 9758.0], [1.0, 9281.0], [3.0, 12435.0]], "isOverall": false, "label": "Successes", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 1000, "maxX": 4.0, "title": "Latencies Vs Request"}},
    getOptions: function() {
        return{
            series: {
                lines: {
                    show: false
                },
                points: {
                    show: true
                }
            },
            xaxis: {
                axisLabel: "Global number of requests per second",
                axisLabelUseCanvas: true,
                axisLabelFontSizePixels: 12,
                axisLabelFontFamily: 'Verdana, Arial',
                axisLabelPadding: 20,
            },
            yaxis: {
                axisLabel: "Median Latency in ms",
                axisLabelUseCanvas: true,
                axisLabelFontSizePixels: 12,
                axisLabelFontFamily: 'Verdana, Arial',
                axisLabelPadding: 20,
            },
            legend: { noColumns: 2,show: true, container: '#legendLatencyVsRequest' },
            selection: {
                mode: 'xy'
            },
            grid: {
                hoverable: true // IMPORTANT! this is needed for tooltip to work
            },
            tooltip: true,
            tooltipOpts: {
                content: "%s : Median Latency time at %x req/s was %y ms"
            },
            colors: ["#9ACD32", "#FF6347"]
        };
    },
    createGraph: function () {
        var data = this.data;
        var dataset = prepareData(data.result.series, $("#choicesLatencyVsRequest"));
        var options = this.getOptions();
        prepareOptions(options, data);
        $.plot($("#flotLatenciesVsRequest"), dataset, options);
        // setup overview
        $.plot($("#overviewLatenciesVsRequest"), dataset, prepareOverviewOptions(options));
    }
};

// Latencies vs Request
function refreshLatenciesVsRequest() {
        var infos = latenciesVsRequestInfos;
        prepareSeries(infos.data);
        if(isGraph($("#flotLatenciesVsRequest"))){
            infos.createGraph();
        }else{
            var choiceContainer = $("#choicesLatencyVsRequest");
            createLegend(choiceContainer, infos);
            infos.createGraph();
            setGraphZoomable("#flotLatenciesVsRequest", "#overviewLatenciesVsRequest");
            $('#footerLatenciesVsRequest .legendColorBox > div').each(function(i){
                $(this).clone().prependTo(choiceContainer.find("li").eq(i));
            });
        }
};

var hitsPerSecondInfos = {
        data: {"result": {"minY": 1.0, "minX": 1.787901E12, "maxY": 1.0, "series": [{"data": [[1.787901E12, 1.0]], "isOverall": false, "label": "hitsPerSecond", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 60000, "maxX": 1.787901E12, "title": "Hits Per Second"}},
        getOptions: function() {
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of hits / sec",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: "#legendHitsPerSecond"
                },
                selection: {
                    mode : 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s at %x was %y.2 hits/sec"
                }
            };
        },
        createGraph: function createGraph() {
            var data = this.data;
            var dataset = prepareData(data.result.series, $("#choicesHitsPerSecond"));
            var options = this.getOptions();
            prepareOptions(options, data);
            $.plot($("#flotHitsPerSecond"), dataset, options);
            // setup overview
            $.plot($("#overviewHitsPerSecond"), dataset, prepareOverviewOptions(options));
        }
};

// Hits per second
function refreshHitsPerSecond(fixTimestamps) {
    var infos = hitsPerSecondInfos;
    prepareSeries(infos.data);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if (isGraph($("#flotHitsPerSecond"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesHitsPerSecond");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotHitsPerSecond", "#overviewHitsPerSecond");
        $('#footerHitsPerSecond .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
}

var codesPerSecondInfos = {
        data: {"result": {"minY": 1.0, "minX": 1.787901E12, "maxY": 1.0, "series": [{"data": [[1.787901E12, 1.0]], "isOverall": false, "label": "202", "isController": false}], "supportsControllersDiscrimination": false, "granularity": 60000, "maxX": 1.787901E12, "title": "Codes Per Second"}},
        getOptions: function(){
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of responses / sec",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: "#legendCodesPerSecond"
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "Number of Response Codes %s at %x was %y.2 responses / sec"
                }
            };
        },
    createGraph: function() {
        var data = this.data;
        var dataset = prepareData(data.result.series, $("#choicesCodesPerSecond"));
        var options = this.getOptions();
        prepareOptions(options, data);
        $.plot($("#flotCodesPerSecond"), dataset, options);
        // setup overview
        $.plot($("#overviewCodesPerSecond"), dataset, prepareOverviewOptions(options));
    }
};

// Codes per second
function refreshCodesPerSecond(fixTimestamps) {
    var infos = codesPerSecondInfos;
    prepareSeries(infos.data);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotCodesPerSecond"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesCodesPerSecond");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotCodesPerSecond", "#overviewCodesPerSecond");
        $('#footerCodesPerSecond .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var transactionsPerSecondInfos = {
        data: {"result": {"minY": 1.0, "minX": 1.787901E12, "maxY": 1.0, "series": [{"data": [[1.787901E12, 1.0]], "isOverall": false, "label": "POST /bookings-success", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 60000, "maxX": 1.787901E12, "title": "Transactions Per Second"}},
        getOptions: function(){
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of transactions / sec",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: "#legendTransactionsPerSecond"
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s at %x was %y transactions / sec"
                }
            };
        },
    createGraph: function () {
        var data = this.data;
        var dataset = prepareData(data.result.series, $("#choicesTransactionsPerSecond"));
        var options = this.getOptions();
        prepareOptions(options, data);
        $.plot($("#flotTransactionsPerSecond"), dataset, options);
        // setup overview
        $.plot($("#overviewTransactionsPerSecond"), dataset, prepareOverviewOptions(options));
    }
};

// Transactions per second
function refreshTransactionsPerSecond(fixTimestamps) {
    var infos = transactionsPerSecondInfos;
    prepareSeries(infos.data);
    if(infos.data.result.series.length == 0) {
        setEmptyGraph("#bodyTransactionsPerSecond");
        return;
    }
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotTransactionsPerSecond"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesTransactionsPerSecond");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotTransactionsPerSecond", "#overviewTransactionsPerSecond");
        $('#footerTransactionsPerSecond .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

var totalTPSInfos = {
        data: {"result": {"minY": 1.0, "minX": 1.787901E12, "maxY": 1.0, "series": [{"data": [[1.787901E12, 1.0]], "isOverall": false, "label": "Transaction-success", "isController": false}, {"data": [], "isOverall": false, "label": "Transaction-failure", "isController": false}], "supportsControllersDiscrimination": true, "granularity": 60000, "maxX": 1.787901E12, "title": "Total Transactions Per Second"}},
        getOptions: function(){
            return {
                series: {
                    lines: {
                        show: true
                    },
                    points: {
                        show: true
                    }
                },
                xaxis: {
                    mode: "time",
                    timeformat: getTimeFormat(this.data.result.granularity),
                    axisLabel: getElapsedTimeLabel(this.data.result.granularity),
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20,
                },
                yaxis: {
                    axisLabel: "Number of transactions / sec",
                    axisLabelUseCanvas: true,
                    axisLabelFontSizePixels: 12,
                    axisLabelFontFamily: 'Verdana, Arial',
                    axisLabelPadding: 20
                },
                legend: {
                    noColumns: 2,
                    show: true,
                    container: "#legendTotalTPS"
                },
                selection: {
                    mode: 'xy'
                },
                grid: {
                    hoverable: true // IMPORTANT! this is needed for tooltip to
                                    // work
                },
                tooltip: true,
                tooltipOpts: {
                    content: "%s at %x was %y transactions / sec"
                },
                colors: ["#9ACD32", "#FF6347"]
            };
        },
    createGraph: function () {
        var data = this.data;
        var dataset = prepareData(data.result.series, $("#choicesTotalTPS"));
        var options = this.getOptions();
        prepareOptions(options, data);
        $.plot($("#flotTotalTPS"), dataset, options);
        // setup overview
        $.plot($("#overviewTotalTPS"), dataset, prepareOverviewOptions(options));
    }
};

// Total Transactions per second
function refreshTotalTPS(fixTimestamps) {
    var infos = totalTPSInfos;
    // We want to ignore seriesFilter
    prepareSeries(infos.data, false, true);
    if(fixTimestamps) {
        fixTimeStamps(infos.data.result.series, 0);
    }
    if(isGraph($("#flotTotalTPS"))){
        infos.createGraph();
    }else{
        var choiceContainer = $("#choicesTotalTPS");
        createLegend(choiceContainer, infos);
        infos.createGraph();
        setGraphZoomable("#flotTotalTPS", "#overviewTotalTPS");
        $('#footerTotalTPS .legendColorBox > div').each(function(i){
            $(this).clone().prependTo(choiceContainer.find("li").eq(i));
        });
    }
};

// Collapse the graph matching the specified DOM element depending the collapsed
// status
function collapse(elem, collapsed){
    if(collapsed){
        $(elem).parent().find(".fa-chevron-up").removeClass("fa-chevron-up").addClass("fa-chevron-down");
    } else {
        $(elem).parent().find(".fa-chevron-down").removeClass("fa-chevron-down").addClass("fa-chevron-up");
        if (elem.id == "bodyBytesThroughputOverTime") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshBytesThroughputOverTime(true);
            }
            document.location.href="#bytesThroughputOverTime";
        } else if (elem.id == "bodyLatenciesOverTime") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshLatenciesOverTime(true);
            }
            document.location.href="#latenciesOverTime";
        } else if (elem.id == "bodyCustomGraph") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshCustomGraph(true);
            }
            document.location.href="#responseCustomGraph";
        } else if (elem.id == "bodyConnectTimeOverTime") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshConnectTimeOverTime(true);
            }
            document.location.href="#connectTimeOverTime";
        } else if (elem.id == "bodyResponseTimePercentilesOverTime") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshResponseTimePercentilesOverTime(true);
            }
            document.location.href="#responseTimePercentilesOverTime";
        } else if (elem.id == "bodyResponseTimeDistribution") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshResponseTimeDistribution();
            }
            document.location.href="#responseTimeDistribution" ;
        } else if (elem.id == "bodySyntheticResponseTimeDistribution") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshSyntheticResponseTimeDistribution();
            }
            document.location.href="#syntheticResponseTimeDistribution" ;
        } else if (elem.id == "bodyActiveThreadsOverTime") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshActiveThreadsOverTime(true);
            }
            document.location.href="#activeThreadsOverTime";
        } else if (elem.id == "bodyTimeVsThreads") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshTimeVsThreads();
            }
            document.location.href="#timeVsThreads" ;
        } else if (elem.id == "bodyCodesPerSecond") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshCodesPerSecond(true);
            }
            document.location.href="#codesPerSecond";
        } else if (elem.id == "bodyTransactionsPerSecond") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshTransactionsPerSecond(true);
            }
            document.location.href="#transactionsPerSecond";
        } else if (elem.id == "bodyTotalTPS") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshTotalTPS(true);
            }
            document.location.href="#totalTPS";
        } else if (elem.id == "bodyResponseTimeVsRequest") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshResponseTimeVsRequest();
            }
            document.location.href="#responseTimeVsRequest";
        } else if (elem.id == "bodyLatenciesVsRequest") {
            if (isGraph($(elem).find('.flot-chart-content')) == false) {
                refreshLatenciesVsRequest();
            }
            document.location.href="#latencyVsRequest";
        }
    }
}

/*
 * Activates or deactivates all series of the specified graph (represented by id parameter)
 * depending on checked argument.
 */
function toggleAll(id, checked){
    var placeholder = document.getElementById(id);

    var cases = $(placeholder).find(':checkbox');
    cases.prop('checked', checked);
    $(cases).parent().children().children().toggleClass("legend-disabled", !checked);

    var choiceContainer;
    if ( id == "choicesBytesThroughputOverTime"){
        choiceContainer = $("#choicesBytesThroughputOverTime");
        refreshBytesThroughputOverTime(false);
    } else if(id == "choicesResponseTimesOverTime"){
        choiceContainer = $("#choicesResponseTimesOverTime");
        refreshResponseTimeOverTime(false);
    }else if(id == "choicesResponseCustomGraph"){
        choiceContainer = $("#choicesResponseCustomGraph");
        refreshCustomGraph(false);
    } else if ( id == "choicesLatenciesOverTime"){
        choiceContainer = $("#choicesLatenciesOverTime");
        refreshLatenciesOverTime(false);
    } else if ( id == "choicesConnectTimeOverTime"){
        choiceContainer = $("#choicesConnectTimeOverTime");
        refreshConnectTimeOverTime(false);
    } else if ( id == "choicesResponseTimePercentilesOverTime"){
        choiceContainer = $("#choicesResponseTimePercentilesOverTime");
        refreshResponseTimePercentilesOverTime(false);
    } else if ( id == "choicesResponseTimePercentiles"){
        choiceContainer = $("#choicesResponseTimePercentiles");
        refreshResponseTimePercentiles();
    } else if(id == "choicesActiveThreadsOverTime"){
        choiceContainer = $("#choicesActiveThreadsOverTime");
        refreshActiveThreadsOverTime(false);
    } else if ( id == "choicesTimeVsThreads"){
        choiceContainer = $("#choicesTimeVsThreads");
        refreshTimeVsThreads();
    } else if ( id == "choicesSyntheticResponseTimeDistribution"){
        choiceContainer = $("#choicesSyntheticResponseTimeDistribution");
        refreshSyntheticResponseTimeDistribution();
    } else if ( id == "choicesResponseTimeDistribution"){
        choiceContainer = $("#choicesResponseTimeDistribution");
        refreshResponseTimeDistribution();
    } else if ( id == "choicesHitsPerSecond"){
        choiceContainer = $("#choicesHitsPerSecond");
        refreshHitsPerSecond(false);
    } else if(id == "choicesCodesPerSecond"){
        choiceContainer = $("#choicesCodesPerSecond");
        refreshCodesPerSecond(false);
    } else if ( id == "choicesTransactionsPerSecond"){
        choiceContainer = $("#choicesTransactionsPerSecond");
        refreshTransactionsPerSecond(false);
    } else if ( id == "choicesTotalTPS"){
        choiceContainer = $("#choicesTotalTPS");
        refreshTotalTPS(false);
    } else if ( id == "choicesResponseTimeVsRequest"){
        choiceContainer = $("#choicesResponseTimeVsRequest");
        refreshResponseTimeVsRequest();
    } else if ( id == "choicesLatencyVsRequest"){
        choiceContainer = $("#choicesLatencyVsRequest");
        refreshLatenciesVsRequest();
    }
    var color = checked ? "black" : "#818181";
    if(choiceContainer != null) {
        choiceContainer.find("label").each(function(){
            this.style.color = color;
        });
    }
}

